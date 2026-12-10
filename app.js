// Plano do dia · Clínica KF
// Lê o plano do dia no Supabase com a chave pessoal (link ?k=...) e grava as marcações.
{
const CFG = window.KF;
const TZ = 'America/Bahia';
const COR = { red: 'var(--red)', lil: 'var(--lil)', amb: 'var(--amb)', grn: 'var(--grn)', brn: 'var(--brown)' };
const $ = id => document.getElementById(id);
const MIC = id => `<button type="button" class="mic" data-mic="${id}" aria-label="Falar em vez de digitar"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg></button>`;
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
let F = null, fontesEm = 0;  // agenda do Faccia e pendências do Kommo (função kf-tarefas)
const abertosD = new Set();  // <details> abertos (sobrevivem à releitura)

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

async function funcao(body, signal) {
  const r = await fetch(`${CFG.url}/functions/v1/kf-tarefas`, {
    method: 'POST', signal,
    headers: { apikey: CFG.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ chave, ...body }),
    cache: 'no-store',
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error((j && j.erro) || 'erro');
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
    if (marca && !feita) bts.push(`<button class="link lil" data-a="ia">Pergunte à IA</button>`);
    if (marca && !feita && !adiada && adiando !== t.id) bts.push(`<button class="link" data-a="adiar">Deixar para amanhã</button>`);
    if (marca && adiada) bts.push(`<button class="link" data-a="hoje">Voltar para hoje</button>`);
    if (bts.length) corpo += `<div class="acoes">${bts.join('')}</div>`;
    if (marca && adiando === t.id) corpo += `<form class="adiar" data-a="salvar-adiar"><label for="mot-${t.id}">Por que fica para amanhã?</label><div class="campo"><input id="mot-${t.id}" maxlength="200" autocomplete="off" enterkeyhint="done" placeholder="Ex.: paciente pediu para falar amanhã" value="${esc(motivo)}">${MIC(`mot-${t.id}`)}</div><div class="acoes"><button class="copy" type="submit"${motivo.trim().length < 3 ? ' disabled' : ''}>Deixar para amanhã</button><button class="link" type="button" data-a="cancelar">Cancelar</button></div></form>`;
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
  const al = [...(p.plano?.alertas || [])];
  // automático: pendências do Kommo paradas há 3 dias ou mais
  const velhas = pendDe(p).filter(t => t.atraso >= 3).sort((a, b) => b.atraso - a.atraso);
  if (velhas.length) {
    const nomes = velhas.slice(0, 3).map(t => t.lead ? t.lead.nome : t.texto).join(', ');
    al.push({ c: 'red', n: `${velhas.length} pendência${velhas.length > 1 ? 's' : ''} do Kommo parada${velhas.length > 1 ? 's' : ''} há 3 dias ou mais`, x: nomes + (velhas.length > 3 ? ' e outras. Veja em Pendências no Kommo.' : '.') });
  }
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
      ${(() => { const k = pendDe(p), a = k.filter(t => t.atraso > 0).length; return F?.pendencias ? `<div class="pl-k">Kommo: ${k.length} pendência${k.length === 1 ? '' : 's'}${a ? `, <span class="tx-red">${a} atrasada${a > 1 ? 's' : ''}</span>` : ''}</div>` : ''; })()}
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
    if (p.id === D.eu.id) h += IA_LINHA;
    h += blocoAlertas(p);
    h += grupos.map(g => { const fe = g.it.filter(t => t.estado === 'feita').length; return `<section id="g-${esc(g.id)}"><h2>${esc(g.l)}<span>${fe} de ${g.it.length} feitas</span></h2>${g.d ? `<p>${esc(g.d)}</p>` : ''}${g.it.map(t => tarefa(t, p, g.c)).join('')}</section>`; }).join('');
  }
  h += blocoFontes(p);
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
  if (cliqueExtra(e)) return;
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
  if (a === 'ia') { const d = t.dados || {}; abrirIA({ n: d.n, x: d.x, s: d.s, i: d.i }); return; }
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


// ---------- agenda do Faccia e pendências do Kommo (só leitura) ----------
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const diaSemana = s => DIAS[new Date(s + 'T12:00:00Z').getUTCDay()];
const QUEM = { renata: 'Renata', deise: 'Deise', carlos: 'Carlos' };
// Equipe vê só as suas. Na aba do Carlos, ele vê todas; nas abas delas, as delas.
function pendDe(p) {
  const it = F?.pendencias?.itens || [];
  return p.papel === 'dono' ? it : it.filter(t => t.dono === p.id);
}
async function carregarFontes() {
  if (!chave || (D && document.visibilityState !== 'visible')) return;
  try {
    F = await funcao({ acao: 'fontes' });
    fontesEm = Date.now();
  } catch (e) {
    if (!F) F = { agendaErro: 'Agenda e pendências fora do ar agora.', pendenciasErro: ' ' };
  }
  if (D && !adiando) { const y = scrollY; render(); scrollTo(0, y); }
}
setInterval(carregarFontes, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - fontesEm > 5 * 60 * 1000) carregarFontes(); });

const det = (id, resumo, corpo) => `<details class="cons" data-det="${id}"${abertosD.has(id) ? ' open' : ''}><summary>${resumo}<span class="chev">›</span></summary><div class="cons-b">${corpo}</div></details>`;

function linhaPend(t, comDono) {
  const cor = t.atraso > 0 ? 'red' : t.atraso === 0 ? 'amb' : 'grn';
  const quando = t.atraso > 1 ? `atrasada há ${t.atraso} dias` : t.atraso === 1 ? 'atrasada desde ontem' : t.atraso === 0 ? `hoje${t.prazo ? ' até ' + hora(t.prazo) : ''}` : t.dia ? `${diaSemana(t.dia)} ${dataCurta(t.dia)}` : 'sem prazo';
  const nome = t.lead ? `${esc(t.lead.nome)} <span class="cod">#${t.lead.id}</span>` : esc(t.texto);
  const etapa = t.lead ? [t.lead.funil, t.lead.etapa].filter(Boolean).join(' · ') : '';
  return `<div class="pd" data-pend="${t.id}"><i style="background:${COR[cor]}"></i><div><div class="pd-n">${t.url ? `<a href="${esc(t.url)}" target="_blank" rel="noopener">${nome}</a>` : nome}</div>
    <div class="pd-x">${t.lead ? esc(t.texto) + ' · ' : ''}<span class="tx-${cor}">${quando}</span>${comDono ? ` · ${esc(QUEM[t.dono] || t.dono)}` : ''}${etapa ? `<br>${esc(etapa)}` : ''}</div></div>
    <button class="link lil" data-pia="${t.id}" aria-label="Pergunte à IA sobre ${esc(t.lead?.nome || t.texto)}">IA</button></div>`;
}

function blocoFontes(p) {
  if (!F) return `<div class="fontes"><h2>Para consultar</h2><p class="cons-v">Lendo agenda e pendências…</p></div>`;
  let h = '<div class="fontes"><h2>Para consultar</h2>';
  // Pendências do Kommo
  if (F.pendencias) {
    const it = pendDe(p).slice().sort((a, b) => (b.atraso > 0) - (a.atraso > 0) || (a.atraso > 0 ? b.atraso - a.atraso : (a.prazo || '9').localeCompare(b.prazo || '9')));
    const atr = it.filter(t => t.atraso > 0).length, hj = it.filter(t => t.atraso === 0).length;
    const lim = abertosD.has('pend-todas') ? it.length : 12;
    const corpo = it.length ? it.slice(0, lim).map(t => linhaPend(t, p.papel === 'dono')).join('') + (it.length > lim ? `<button class="link" data-todas="pend-todas">Ver todas (${it.length})</button>` : '') + `<p class="cons-v">Do Kommo, atualizado às ${hora(F.pendencias.em)}. Toque no nome para abrir o card.</p>` : `<p class="cons-v">Nenhuma tarefa aberta no Kommo${p.papel === 'dono' ? '' : ' para ' + esc(p.nome)}.</p>`;
    h += det('pend', `<span><b>Pendências no Kommo</b><small>${it.length ? `${it.length} aberta${it.length > 1 ? 's' : ''}${atr ? ` · <span class="tx-red">${atr} atrasada${atr > 1 ? 's' : ''}</span>` : ''}${hj ? ` · ${hj} para hoje` : ''}` : 'nada em aberto'}</small></span>`, corpo);
  } else if (F.pendenciasErro?.trim()) h += `<p class="cons-v">${esc(F.pendenciasErro)}</p>`;
  // Agenda do Faccia
  if (F.agenda) {
    const it = F.agenda.itens || [], hoje = F.agenda.hoje;
    const deHoje = it.filter(a => a.dia === hoje), prox = it.filter(a => a.dia > hoje);
    const linha = a => `<div class="ag"><span class="time">${esc(a.h)}</span><div><b>${esc(a.p || '—')}</b><span>${esc(a.tipo)}${a.st ? ' · ' + esc(a.st) : ''}${a.pg ? ' · ' + esc(a.pg) : ''}</span></div>${(a.q || []).map(c => `<i class="q" style="background:${COR[c]}"></i>`).join('')}</div>`;
    const porDia = {};
    prox.forEach(a => (porDia[a.dia] = porDia[a.dia] || []).push(a));
    let corpo = deHoje.length ? deHoje.map(linha).join('') : '<p class="cons-v">Nada marcado para hoje.</p>';
    if (prox.length) corpo += Object.keys(porDia).map(d => `<h4>${diaSemana(d)} ${dataCurta(d)} <span>${porDia[d].length}</span></h4>${porDia[d].map(linha).join('')}`).join('');
    corpo += `<p class="cons-v">Do Faccia, só leitura (atualizado às ${hora(F.agenda.em)}). Quem mexe na agenda é a Dra. Kamila, a Renata ou a Deise.</p>`;
    h += det('agenda', `<span><b>Agenda do Faccia</b><small>hoje ${deHoje.length} atendimento${deHoje.length === 1 ? '' : 's'}${prox.length ? ` · próximos 7 dias ${prox.length}` : ''}</small></span>`, corpo);
  } else if (F.agendaErro) h += `<p class="cons-v">${esc(F.agendaErro)}</p>`;
  return h + '</div>';
}

// ---------- Pergunte à IA ----------
const IA_LINHA = `<button class="ia-btn" data-ia="1"><span class="ia-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg></span><span><b>Pergunte à IA</b><small>Cole o que a paciente respondeu e veja como conduzir.</small></span><span class="chev">›</span></button>`;
const OBJ = window.OBJECOES || [];
const semAcento = x => String(x).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
let iaCtx = null, iaCtl = null, iaR = null, iaSel = 0;
const primeiroNome = () => iaCtx?.n ? String(iaCtx.n).trim().split(/\s+/)[0] : '[Nome]';
function acharObjecao(q) {
  const t = semAcento(q); let melhor = null, nota = 0;
  for (const o of OBJ) for (const f of o.falas) { const k = semAcento(f); if (t.includes(k) && k.length > nota) { melhor = o; nota = k.length; } }
  return melhor;
}
function prontasHTML() {
  if (!OBJ.length) return '';
  const temas = [...new Set(OBJ.map(o => o.tema))];
  return `<details class="ia-pr"><summary>Respostas prontas para objeções <span>${OBJ.length}</span></summary>${temas.map(t => `<h5>${esc(t)}</h5><div class="ia-pr-l">${OBJ.filter(o => o.tema === t).map(o => `<button data-obj="${esc(o.id)}">${esc(o.titulo)}</button>`).join('')}</div>`).join('')}</details>`;
}
function abrirIA(ctx) {
  iaCtx = ctx && ctx.n ? ctx : null; iaR = null;
  $('iactx').innerHTML = iaCtx ? `<div class="ia-ctx"><span>Sobre <b>${esc(iaCtx.n)}</b>${iaCtx.x ? ': ' + esc(iaCtx.x) : ''}</span><button class="link" data-iax="semctx">tirar</button></div>` : '';
  $('iaex').innerHTML = prontasHTML();
  $('iares').innerHTML = '';
  $('veu').hidden = false; $('iaf').hidden = false;
  requestAnimationFrame(() => { $('veu').classList.add('on'); $('iaf').classList.add('on'); $('iaq').focus({ preventScroll: true }); });
}
function fecharIA() {
  pararVoz(); iaCtl?.abort();
  $('veu').classList.remove('on'); $('iaf').classList.remove('on');
  setTimeout(() => { $('iaf').hidden = true; $('veu').hidden = true; }, 250);
}
function mostrarIA(r) {
  iaR = r;
  const ab = (r.abordagens || []).filter(x => x && x.mensagem);
  r.abordagens = ab;
  const rec = Math.min(Math.max(Number(r.recomendada) || 0, 0), Math.max(ab.length - 1, 0));
  if (iaSel >= ab.length) iaSel = rec;
  const nd = (r.nao_diga || []).filter(Boolean), a = ab[iaSel];
  $('iares').innerHTML = `<div class="ia-r">
    <h4>Conduta</h4><p>${esc(r.conduta)}</p>
    ${ab.length ? `<h4>Abordagens</h4><div class="ganchos" role="radiogroup" aria-label="Escolha a abordagem">${ab.map((x, k) => `<button role="radio" aria-checked="${k === iaSel}" data-ab="${k}">${String.fromCharCode(65 + k)} · ${esc(x.nome)}${k === rec ? ' ★' : ''}</button>`).join('')}</div>
      ${a.base ? `<p class="ia-base">${iaSel === rec ? 'Recomendada · ' : ''}${esc(a.base)}</p>` : ''}
      <div class="msg" id="iamsg">${esc(a.mensagem)}</div><div class="acoes"><button class="copy" data-iax="copiar">Copiar mensagem</button></div>` : ''}
    ${r.porque ? `<h4>Por que a ★</h4><p>${esc(r.porque)}</p>` : ''}
    ${nd.length ? `<h4>Não diga</h4><ul class="nd">${nd.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${r.proximo_passo ? `<h4>Depois</h4><p>${esc(r.proximo_passo)}</p>` : ''}
    ${r.pronta ? `<p class="ia-av">Resposta pronta da KF${r.achada ? `, achada pelo que ela escreveu (“${esc(r.titulo)}”)` : ''}. Troque o que estiver entre colchetes antes de enviar.${r.achada ? ' <button class="link" data-iax="forcar">Pedir à IA uma versão para este caso</button>' : ''}</p>` : `<p class="ia-av">Sugestão da IA com as regras da KF. Leia antes de enviar.</p>`}</div>`;
}
function mostrarPronta(o, achada) {
  const nome = primeiroNome();
  iaSel = o.recomendada || 0;
  mostrarIA({ ...o, pronta: true, achada, abordagens: o.abordagens.map(a => ({ ...a, mensagem: a.mensagem.replace(/\[Nome\]/g, nome) })) });
}
async function perguntarIA(forcar) {
  const q = $('iaq').value.trim();
  if (q.length < 3) { $('iaq').focus(); return; }
  const o = forcar ? null : acharObjecao(q);
  if (o) { iaCtl?.abort(); mostrarPronta(o, true); return; }
  iaCtl?.abort(); iaCtl = new AbortController();
  $('iago').disabled = true; $('iago').textContent = 'Pensando…';
  $('iares').innerHTML = `<div class="ia-load"><i></i><i></i><i></i></div>`;
  try {
    const out = await funcao({ acao: 'ia', pergunta: q, contexto: iaCtx }, iaCtl.signal);
    if (out.erro) $('iares').innerHTML = `<p class="ia-av">${esc(out.erro)}</p>`;
    else if (out.r && out.r.conduta) { iaSel = Math.max(0, Number(out.r.recomendada) || 0); mostrarIA(out.r); }
    else $('iares').innerHTML = `<div class="ia-r"><p>${esc(out.texto || 'Sem resposta.')}</p></div>`;
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    $('iares').innerHTML = `<p class="ia-av">${e && e.message === 'acesso negado' ? 'Este link não vale mais.' : 'Não consegui responder agora. Confira a internet e tente de novo.'}</p>`;
  } finally { $('iago').disabled = false; $('iago').textContent = 'Ver conduta'; }
}
$('iaform').addEventListener('submit', e => { e.preventDefault(); perguntarIA(false); });
$('veu').addEventListener('click', fecharIA);
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('iaf').hidden) fecharIA(); });

// ---------- falar em vez de digitar (todo campo de texto tem microfone) ----------
const Reco = window.SpeechRecognition || window.webkitSpeechRecognition;
let reco = null, recoBtn = null;
function pararVoz() { try { reco?.stop(); } catch (e) {} }
function ditar(btn) {
  const campo = $(btn.dataset.mic); if (!campo) return;
  if (reco) { const mesmo = recoBtn === btn; pararVoz(); if (mesmo) return; }
  if (!Reco) { campo.focus(); toast('Toque no microfone do teclado para falar.'); return; }
  const base = campo.value ? campo.value.replace(/\s*$/, ' ') : '';
  reco = new Reco(); recoBtn = btn;
  reco.lang = 'pt-BR'; reco.interimResults = true; reco.continuous = true;
  reco.onresult = ev => { let t = ''; for (const r of ev.results) t += r[0].transcript; campo.value = base + t.trim(); campo.dispatchEvent(new Event('input', { bubbles: true })); };
  reco.onerror = ev => { if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { campo.focus(); toast('Sem acesso ao microfone aqui. Use o microfone do teclado.'); } };
  reco.onend = () => { btn.classList.remove('on'); btn.setAttribute('aria-label', 'Falar em vez de digitar'); reco = null; recoBtn = null; };
  btn.classList.add('on'); btn.setAttribute('aria-label', 'Parar de ouvir');
  try { reco.start(); toast('Pode falar. Toque de novo para parar.'); } catch (e) { reco.onend(); campo.focus(); toast('Use o microfone do teclado para falar.'); }
}

// cliques que não são de tarefa
function cliqueExtra(e) {
  const mb = e.target.closest('[data-mic]'); if (mb) { e.preventDefault(); ditar(mb); return true; }
  if (e.target.closest('[data-ia]')) { abrirIA(null); return true; }
  const pi = e.target.closest('[data-pia]');
  if (pi) {
    const t = (F?.pendencias?.itens || []).find(x => String(x.id) === pi.dataset.pia);
    if (t) abrirIA({ n: t.lead?.nome || '', x: [t.texto, t.lead?.etapa].filter(Boolean).join(' · ') });
    return true;
  }
  const td = e.target.closest('[data-todas]'); if (td) { abertosD.add(td.dataset.todas); render(); return true; }
  const ob = e.target.closest('[data-obj]'); if (ob) { const o = OBJ.find(x => x.id === ob.dataset.obj); if (o) mostrarPronta(o, false); return true; }
  const ab = e.target.closest('[data-ab]'); if (ab && iaR) { iaSel = Number(ab.dataset.ab); mostrarIA(iaR); return true; }
  const ix = e.target.closest('[data-iax]')?.dataset.iax;
  if (ix === 'fechar') { fecharIA(); return true; }
  if (ix === 'semctx') { iaCtx = null; $('iactx').innerHTML = ''; return true; }
  if (ix === 'forcar') { perguntarIA(true); return true; }
  if (ix === 'copiar') {
    const b = e.target.closest('.copy'), txt = $('iamsg')?.textContent || '';
    Promise.resolve().then(() => navigator.clipboard.writeText(txt)).then(() => { b.textContent = 'Copiado ✓'; b.classList.add('ok'); setTimeout(() => { b.textContent = 'Copiar mensagem'; b.classList.remove('ok'); }, 2500); })
      .catch(() => { const r = document.createRange(); r.selectNodeContents($('iamsg')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = 'Selecionado: copie'; });
    return true;
  }
  return false;
}
document.addEventListener('toggle', e => {
  const d = e.target; if (!d.matches || !d.matches('details[data-det]')) return;
  if (d.open) abertosD.add(d.dataset.det); else abertosD.delete(d.dataset.det);
}, true);

carregar();
carregarFontes();
}
