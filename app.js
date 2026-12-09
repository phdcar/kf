// Plano do dia · Clínica KF
// Lê o plano do dia no Supabase com a chave pessoal (link ?k=...) e grava as marcações.
{
const CFG = window.KF;
const TZ = 'America/Bahia';
const COR = { red: 'var(--red)', lil: 'var(--lil)', amb: 'var(--amb)', grn: 'var(--grn)', brn: 'var(--brown)' };
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- chave pessoal ----------
let chave = new URLSearchParams(location.search).get('k') || '';
try {
  if (chave) localStorage.setItem('kf-plano-chave', chave);
  else chave = localStorage.getItem('kf-plano-chave') || '';
} catch (e) {}

// ---------- estado ----------
let D = null;            // resposta de tarefas_abrir
let aba = null;          // pessoa mostrada
const abertos = new Set();
let adiando = null, motivo = '';
let ocupado = 0, ultimaCarga = 0;

async function rpc(fn, body) {
  const r = await fetch(`${CFG.url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: CFG.key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    const e = new Error((j && j.message) || 'erro');
    e.negado = j && j.code === '28000';
    throw e;
  }
  return j;
}

// ---------- datas e horas (sempre no horário de Salvador) ----------
const hora = iso => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const dataLonga = s => {
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', timeZone: 'UTC' });
  return t.charAt(0).toUpperCase() + t.slice(1).replace(',', ',');
};
const dataCurta = s => { const [, m, d] = s.split('-'); return `${d}/${m}`; };
function diaEncerrado() {
  if (!D) return false;
  if (D.data < D.hoje) return true;
  if (D.data > D.hoje) return false;
  const agora = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ });
  return agora >= CFG.fechamento;
}

// ---------- montagem ----------
const pessoa = id => D.pessoas.find(p => p.id === id);
const souDono = () => D.eu.papel === 'dono';
const podeMarcar = p => p.id === D.eu.id;

function gruposDe(p) {
  const pl = p.plano || {};
  const defs = (pl.grupos || []).filter(g => g.id !== 'encerrar');
  const resto = p.tarefas.filter(t => !t.obrigatoria);
  const out = [];
  const atr = resto.filter(t => t.grupo === 'atrasadas');
  if (atr.length) out.push({ id: 'atrasadas', l: 'Atrasadas de ontem', c: 'red', d: 'Ficaram de ontem. Resolva primeiro.', it: atr });
  for (const g of defs) {
    const it = resto.filter(t => t.grupo === g.id);
    if (it.length) out.push({ ...g, it });
  }
  const conhecidos = new Set(['atrasadas', ...defs.map(g => g.id)]);
  const soltas = resto.filter(t => !conhecidos.has(t.grupo));
  if (soltas.length) out.push({ id: 'outras', l: 'Outras', c: 'brn', d: '', it: soltas });
  return out;
}
const corGrupo = (p, t) => {
  if (t.grupo === 'atrasadas') return 'red';
  return ((p.plano?.grupos || []).find(g => g.id === t.grupo) || {}).c || 'brn';
};

function tarefa(t, p, c) {
  const d = t.dados || {};
  const feita = t.estado === 'feita', adiada = t.estado === 'adiada';
  const marca = podeMarcar(p);
  const temCorpo = d.m || d.i || d.s || d.tags || d.se || d.nt || d.w || marca;
  const cls = ['task', feita && 'done', adiada && 'adiada', abertos.has(t.id) && 'open'].filter(Boolean).join(' ');
  const quem = souDono() && !marca && t.marcado_por ? ` por ${esc(t.marcado_por)}` : '';
  let selo = '';
  if (feita) selo = `<span class="hora">✓ feito às ${hora(t.marcado_em)}${quem}</span>`;
  if (adiada) selo = `<span class="hora">↷ para amanhã</span>`;
  const linhaMot = adiada && t.motivo ? `<span class="mot">${esc(t.motivo)}</span>` : '';
  const linhaOntem = t.atrasada_de ? `<span class="ontem">De ${dataCurta(t.atrasada_de)}${d.estado_ontem === 'adiada' && d.motivo_ontem ? ` · adiada: ${esc(d.motivo_ontem)}` : ''}</span>` : '';
  const ini = d.h ? `<span class="time">${esc(d.h)}</span>` : `<span class="dot" style="background:${COR[c] || COR.brn}"></span>`;
  let corpo = '';
  if (temCorpo) {
    corpo += d.tags ? d.tags.map(([a, k]) => `<span class="tag c-${esc(k)}">${esc(a)}</span>`).join('') : '';
    corpo += d.s ? `<p class="said">${esc(d.s)}</p>` : '';
    corpo += d.i ? `<p class="note">${esc(d.i)}</p>` : '';
    corpo += d.m ? `<div class="msg">${esc(d.m)}</div>` : '';
    corpo += d.se ? `<ul class="if">${d.se.map(([a, b]) => `<li><b>Se disser:</b> ${esc(a)}<br>${esc(b)}</li>`).join('')}</ul>` : '';
    corpo += d.nt ? `<p class="note">➜ ${esc(d.nt)}</p>` : '';
    corpo += d.w ? `<p class="warn">⚠ ${esc(d.w)}</p>` : '';
    const bts = [];
    if (d.m) bts.push(`<button class="copy" data-a="copiar">Copiar</button>`);
    if (marca && !feita && !adiada && adiando !== t.id) bts.push(`<button class="link" data-a="adiar">Deixar para amanhã</button>`);
    if (marca && adiada) bts.push(`<button class="link" data-a="hoje">Voltar para hoje</button>`);
    if (bts.length) corpo += `<div class="acoes">${bts.join('')}</div>`;
    if (marca && adiando === t.id) corpo += `<form class="adiar" data-a="salvar-adiar"><label for="mot-${t.id}">Por que fica para amanhã?</label><input id="mot-${t.id}" maxlength="200" autocomplete="off" enterkeyhint="done" placeholder="Ex.: paciente pediu para falar amanhã" value="${esc(motivo)}"><div class="acoes"><button class="copy" type="submit"${motivo.trim().length < 3 ? ' disabled' : ''}>Deixar para amanhã</button><button class="link" type="button" data-a="cancelar">Cancelar</button></div></form>`;
  }
  return `<div class="${cls}" data-id="${t.id}"><div class="row"><button class="ck" data-a="marcar"${marca ? '' : ' disabled'} aria-label="${feita ? 'Desmarcar' : 'Marcar'} ${esc(d.n)}${feita ? '' : ' como feito'}"><i></i></button><div><div class="nm">${ini}${esc(d.n)}${selo}</div><div class="ctx">${esc(d.x)}${linhaMot}${linhaOntem}</div></div><div class="chev">${temCorpo ? '›' : ''}</div></div>${temCorpo ? `<div class="body">${corpo}</div>` : ''}</div>`;
}

const conta = ts => ({
  total: ts.length,
  feitas: ts.filter(t => t.estado === 'feita').length,
  adiadas: ts.filter(t => t.estado === 'adiada').length,
  abertas: ts.filter(t => t.estado === 'aberta').length,
});

function blocoEncerrar(p) {
  const ob = p.tarefas.filter(t => t.obrigatoria);
  if (!ob.length) return '';
  const falta = ob.filter(t => t.estado !== 'feita').length;
  const ok = !falta;
  const txt = ok ? 'Tudo o que é obrigatório foi feito.' : 'Enquanto houver item aqui, o dia não está encerrado.';
  return `<div class="fim${ok ? ' ok' : ''}" id="g-encerrar"><div class="fim-h"><h2>Antes de encerrar o dia</h2><span class="pill">${ok ? 'Pronto' : 'Não encerrado'}</span></div><p>${txt}</p>${ob.map(t => tarefa(t, p, 'red')).join('')}</div>`;
}

function blocoAlertas(p) {
  const al = p.plano?.alertas || [];
  if (!al.length) return '';
  return `<div class="alertas" id="g-alerta"><h2>Em alerta</h2>${al.map(a => `<div class="al"><i style="background:${COR[a.c] || COR.red}"></i><div><b>${esc(a.n)}</b><span>${esc(a.x)}</span></div></div>`).join('')}</div>`;
}

function blocoPlacar() {
  const fim = diaEncerrado();
  const eq = D.pessoas.filter(p => p.papel === 'equipe');
  return `<div class="placar">${eq.map(p => {
    const c = conta(p.tarefas);
    const ob = p.tarefas.filter(t => t.obrigatoria && t.estado !== 'feita').length;
    const ult = p.tarefas.map(t => t.marcado_em).filter(Boolean).sort().pop();
    const w = n => c.total ? (100 * n / c.total).toFixed(1) : 0;
    return `<a class="pl" href="#${p.id}"><div class="pl-h"><b>${esc(p.nome)}</b><span>${ult ? 'última marcação ' + hora(ult) : 'nada marcado ainda'}</span></div>
      <div class="bar" aria-hidden="true"><i style="width:${w(c.feitas)}%;background:var(--grn)"></i><i style="width:${w(c.adiadas)}%;background:var(--amb)"></i></div>
      <div class="nums"><div><strong style="color:var(--grn)">${c.feitas}</strong>feitas</div><div><strong style="color:var(--amb)">${c.adiadas}</strong>adiadas</div><div><strong style="color:${fim ? 'var(--red)' : 'var(--ink)'}">${c.abertas}</strong>${fim ? 'esquecidas' : 'em aberto'}</div></div>
      ${p.tarefas.some(t => t.obrigatoria) ? `<div class="pl-f ${ob ? 'no' : 'ok'}">${ob ? `Dia não encerrado: ${ob} obrigatória${ob > 1 ? 's' : ''} em aberto` : 'Obrigatórias feitas'}</div>` : ''}</a>`;
  }).join('')}</div>`;
}

function render() {
  const p = pessoa(aba);
  if (!p) return;
  const pl = p.plano;
  const todas = p.tarefas;
  const c = conta(todas);
  const C = 2 * Math.PI * 40, pc = c.total ? c.feitas / c.total : 0;
  const grupos = gruposDe(p);
  let h = '';
  if (!pl && !todas.length) {
    h = `<h1>${esc(p.id === D.eu.id ? 'Bom dia, ' + p.nome : p.nome)}</h1><p class="vazio">O plano deste dia ainda não foi gravado.</p>`;
  } else {
    h += `<h1>${esc(pl?.titulo || p.nome)}</h1>${pl?.sub ? `<p class="sub">${esc(pl.sub)}</p>` : ''}`;
    if (souDono() && p.id !== D.eu.id) h += `<p class="ver">Você está vendo a lista da ${esc(p.nome)} como ela vê. Só ela marca.</p>`;
    if (D.data > D.hoje) h += `<p class="aviso">Este é o plano de amanhã.</p>`;
    if (souDono() && p.id === D.eu.id) h += blocoPlacar();
    h += blocoEncerrar(p);
    if (grupos.length) {
      h += `<div class="pano"><div class="ring"><svg viewBox="0 0 92 92"><circle cx="46" cy="46" r="40" fill="none" stroke="var(--line)" stroke-width="8"/><circle cx="46" cy="46" r="40" fill="none" stroke="var(--grn)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${C * pc} ${C}" opacity="${pc ? 1 : 0}"/></svg><b><span>${c.feitas}/${c.total}<small>feitas</small></span></b></div>
      <div class="chips">${grupos.map(g => { const r = g.it.filter(t => t.estado === 'aberta').length; const f = g.it.filter(t => t.estado === 'feita').length; return `<button class="chip c-${esc(g.c)}" data-go="${esc(g.id)}"><span class="n">${r}</span><span class="l">${esc(g.l)}${f ? ` · ${f} ✓` : ''}</span></button>`; }).join('')}</div></div>`;
    }
    const dica = pl?.dica;
    if (dica) h += `<div class="tip"><h3>${esc(dica.t)}</h3>${dica.no ? `<p class="no">${esc(dica.no)}</p>` : ''}${dica.yes ? `<p>${esc(dica.yes)}</p>` : ''}</div>`;
    h += blocoAlertas(p);
    h += grupos.map(g => { const fe = g.it.filter(t => t.estado === 'feita').length; return `<section id="g-${esc(g.id)}"><h2>${esc(g.l)}<span>${fe} de ${g.it.length} feitas</span></h2>${g.d ? `<p>${esc(g.d)}</p>` : ''}${g.it.map(t => tarefa(t, p, g.c)).join('')}</section>`; }).join('');
  }
  $('app').innerHTML = h;
  $('dia').textContent = dataLonga(D.data);
  document.title = `Plano do dia · ${p.nome}`;
  if (souDono()) {
    $('nav').hidden = false;
    document.body.classList.add('comnav');
    const ordem = [...D.pessoas.filter(x => x.papel === 'equipe'), ...D.pessoas.filter(x => x.papel === 'dono')];
    $('nav').innerHTML = ordem.map(x => { const r = x.tarefas.filter(t => t.estado === 'aberta').length; return `<a href="#${x.id}" class="${x.id === aba ? 'on' : ''}"><b>${esc(x.nome)}</b><span class="bad${r ? '' : ' ok'}">${r ? r + ' a fazer' : 'tudo feito'}</span></a>`; }).join('');
  }
  if (adiando) { const i = $('mot-' + adiando); if (i && document.activeElement !== i) { i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); } }
}

function telaSemChave(msg) {
  $('app').innerHTML = `<h1>Plano do dia</h1><p class="sub">${esc(msg)}</p>`;
  $('dia').textContent = 'Clínica KF';
}

// ---------- carga e atualização ----------
async function carregar(silencioso) {
  if (!chave) { telaSemChave('Abra pelo seu link pessoal. Se você não tem o link, peça ao Carlos.'); return; }
  if (ocupado) return;
  try {
    const novo = await rpc('tarefas_abrir', { p_chave: chave });
    if (ocupado) return; // uma marcação começou durante a leitura: a próxima leitura traz tudo
    D = novo;
    ultimaCarga = Date.now();
    $('live').hidden = false; $('live').classList.remove('off'); $('live').lastChild.textContent = 'ao vivo';
    escolherAba();
    render();
  } catch (e) {
    if (e.negado) { try { localStorage.removeItem('kf-plano-chave'); } catch (x) {} telaSemChave('Este link não vale mais. Peça um novo ao Carlos.'); return; }
    $('live').hidden = false; $('live').classList.add('off'); $('live').lastChild.textContent = 'sem conexão';
    if (!D) telaSemChave('Sem conexão com a internet. Tente de novo em instantes.');
    else if (!silencioso) toast('Sem conexão. Tentando de novo…');
  }
}
function escolherAba() {
  const h = location.hash.slice(1);
  if (souDono() && pessoa(h)) aba = h;
  else aba = D.eu.id;
}
addEventListener('hashchange', () => { if (!D) return; escolherAba(); abertos.clear(); adiando = null; render(); scrollTo(0, 0); });
setInterval(() => { if (document.visibilityState === 'visible' && !adiando) carregar(true); }, CFG.atualizarSegundos * 1000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - ultimaCarga > 5000) carregar(true); });

// ---------- marcar ----------
async function mudar(t, estado, mot) {
  const antes = { estado: t.estado, marcado_em: t.marcado_em, marcado_por: t.marcado_por, motivo: t.motivo };
  Object.assign(t, { estado, marcado_em: estado === 'aberta' ? null : new Date().toISOString(), marcado_por: estado === 'aberta' ? null : D.eu.nome, motivo: estado === 'adiada' ? mot : null });
  const y = scrollY; render(); scrollTo(0, y);
  ocupado++;
  try {
    const r = await rpc('tarefas_marcar', { p_chave: chave, p_id: t.id, p_estado: estado, p_motivo: mot || null });
    Object.assign(t, r);
  } catch (e) {
    Object.assign(t, antes);
    const y2 = scrollY; render(); scrollTo(0, y2);
    toast(e.negado ? 'Este link não vale mais.' : 'Não salvou: confira a internet e toque de novo.');
  } finally { ocupado--; }
}

let tt;
function toast(m) { const el = $('toast'); el.textContent = m; el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('on'), 3200); }

function acharTarefa(id) { for (const p of D.pessoas) { const t = p.tarefas.find(x => x.id === id); if (t) return [t, p]; } return []; }

document.addEventListener('click', e => {
  const go = e.target.closest('[data-go]');
  if (go) { $('g-' + go.dataset.go)?.scrollIntoView({ behavior: 'smooth' }); return; }
  const tk = e.target.closest('.task');
  if (!tk || !D) return;
  const id = Number(tk.dataset.id);
  const [t, p] = acharTarefa(id);
  if (!t) return;
  const a = e.target.closest('[data-a]')?.dataset.a;
  if (a === 'copiar') {
    const b = e.target.closest('.copy'), txt = tk.querySelector('.msg').textContent;
    Promise.resolve().then(() => navigator.clipboard.writeText(txt)).then(() => { b.textContent = 'Copiado ✓'; b.classList.add('ok'); setTimeout(() => { b.textContent = 'Copiar'; b.classList.remove('ok'); }, 2500); })
      .catch(() => { const r = document.createRange(); r.selectNodeContents(tk.querySelector('.msg')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = 'Selecionado: copie'; });
    return;
  }
  if (a === 'marcar') { if (!podeMarcar(p)) return; mudar(t, t.estado === 'feita' ? 'aberta' : 'feita'); return; }
  if (a === 'adiar') { adiando = id; motivo = ''; abertos.add(id); render(); return; }
  if (a === 'cancelar') { adiando = null; motivo = ''; render(); return; }
  if (a === 'hoje') { mudar(t, 'aberta'); return; }
  if (e.target.closest('.adiar')) return;
  if (e.target.closest('.row')) { tk.classList.toggle('open'); if (tk.classList.contains('open')) abertos.add(id); else abertos.delete(id); }
});
document.addEventListener('input', e => {
  if (!e.target.matches('.adiar input')) return;
  motivo = e.target.value;
  const b = e.target.closest('form').querySelector('[type=submit]');
  b.disabled = motivo.trim().length < 3;
});
document.addEventListener('submit', e => {
  const f = e.target.closest('.adiar');
  if (!f) return;
  e.preventDefault();
  const id = Number(f.closest('.task').dataset.id);
  const [t] = acharTarefa(id);
  const m = motivo.trim();
  if (!t || m.length < 3) return;
  adiando = null; motivo = '';
  mudar(t, 'adiada', m);
});

carregar();
}
