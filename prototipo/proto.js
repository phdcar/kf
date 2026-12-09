// Protótipo do "segundo cérebro" · Clínica KF. Só demonstração: guarda as marcações neste navegador.
{
const D = window.DEMO;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NIVEIS = [
  { id: 'agora', l: 'Agora', d: 'Não pode esperar.', c: 'red' },
  { id: 'hoje', l: 'Hoje', d: 'Antes de encerrar o dia.', c: 'amb' },
  { id: 'semana', l: 'Esta semana', d: 'Oportunidades para cuidar quando der.', c: 'grn' },
];
const VIVAS = ['Feito. Uma a menos na cabeça.', 'Pronto. {n} foi bem cuidada.', 'Isso. Ninguém ficou esperando.', 'Boa. Próxima.', 'Feito com carinho 🌷', '{n} agradece, mesmo sem saber.'];

// ---------- estado (fica neste navegador) ----------
const CHAVE = 'kf-proto-v1';
let S;
function novoEstado() {
  const s = { m: {}, ev: [] };
  for (const e of D.inicio) { s.m[e.id] = { estado: e.estado, h: e.h, motivo: e.motivo }; s.ev.push({ id: e.id, estado: e.estado, h: e.h, motivo: e.motivo }); }
  return s;
}
try { S = JSON.parse(localStorage.getItem(CHAVE)) || novoEstado(); } catch (e) { S = novoEstado(); }
const salvar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(S)); } catch (e) {} };

const todas = () => D.pessoas.flatMap(p => p.tarefas.map(t => [t, p]));
const achar = id => todas().find(([t]) => t.id === id) || [];
const est = t => (S.m[t.id] || {}).estado || 'aberta';
const agoraHM = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Bahia' });
const pessoa = id => D.pessoas.find(p => p.id === id);
const faltam = p => p.tarefas.filter(t => t.nivel !== 'semana' && est(t) === 'aberta');

let aba = 'renata', tema = 0, adiando = null, motivo = '';
const abertos = new Set();

// ---------- peças ----------
function tarefa(t, c) {
  const e = est(t), m = S.m[t.id] || {};
  const feita = e === 'feita', adiada = e === 'adiada';
  const cls = ['task', feita && 'done', adiada && 'adiada', abertos.has(t.id) && 'open'].filter(Boolean).join(' ');
  let selo = ['hoje', 'esta semana'].includes(t.prazo) ? '' : `<span class="prazo c-${c}">${esc(t.prazo)}</span>`;
  if (feita) selo = `<span class="prazo ok">✓ ${esc(m.h)}</span>`;
  if (adiada) selo = `<span class="prazo c-amb">amanhã</span>`;
  const extra = adiada && m.motivo ? `<span class="mot">${esc(m.motivo)}</span>` : (t.ontem && !feita ? `<span class="ontem">Veio de ontem</span>` : '');
  let b = '';
  b += t.tags ? `<div class="tags">${t.tags.map(([a, k]) => `<span class="tag c-${esc(k)}">${esc(a)}</span>`).join('')}</div>` : '';
  b += t.s ? `<p class="said">${esc(t.s)}</p>` : '';
  b += `<div class="msg" data-txt>${esc(t.m)}</div>`;
  b += `<div class="acoes"><button class="copy" data-a="copiar">Copiar mensagem</button><button class="link" data-a="kommo">Abrir no Kommo</button></div>`;
  if (t.se) b += `<div class="se"><h4>Se ela disser</h4>${t.se.map(([q, a]) => `<div class="par"><b>“${esc(q)}”</b><p data-txt>${esc(a)}</p><button class="mini" data-a="copiar">Copiar</button></div>`).join('')}</div>`;
  b += t.nt ? `<p class="note">${esc(t.nt)}</p>` : '';
  b += t.w ? `<p class="warn">${esc(t.w)}</p>` : '';
  if (!feita && !adiada && adiando !== t.id) b += `<div class="acoes fim-acoes"><button class="link" data-a="adiar">Deixar para amanhã</button></div>`;
  if (adiada) b += `<div class="acoes fim-acoes"><button class="link" data-a="hoje">Voltar para hoje</button></div>`;
  if (adiando === t.id) b += `<form class="adiar"><label for="mot">Por que fica para amanhã?</label><input id="mot" maxlength="200" autocomplete="off" enterkeyhint="done" placeholder="Ex.: ela pediu para falar amanhã" value="${esc(motivo)}"><div class="acoes"><button class="copy" type="submit"${motivo.trim().length < 3 ? ' disabled' : ''}>Deixar para amanhã</button><button class="link" type="button" data-a="cancelar">Cancelar</button></div></form>`;
  return `<div class="${cls}" data-id="${t.id}"><div class="row"><button class="ck" data-a="marcar" aria-label="${feita ? 'Desmarcar' : 'Marcar como feito'}: ${esc(t.n)}"><i></i></button><div class="tx"><div class="nm">${esc(t.n)}</div><div class="ctx">${esc(t.x)}${extra}</div></div><div class="dir">${selo}<span class="chev" aria-hidden="true">›</span></div></div><div class="body">${b}</div></div>`;
}

function blocoStatus(p) {
  const f = faltam(p).length;
  if (!f) return `<div class="status ok"><div><b>Dia encerrado</b><span>Tudo o que não podia esperar foi feito, ${esc(p.nome)}. Obrigado. Bom descanso 🌷</span></div></div>`;
  const ag = p.tarefas.filter(t => t.nivel === 'agora' && est(t) === 'aberta').length;
  return `<div class="status"><div><b>Faltam ${f} para encerrar o dia</b><span>${ag ? `${ag} ${ag > 1 ? 'são' : 'é'} para agora.` : 'Nada urgente. Siga no seu ritmo.'}</span></div></div>`;
}

function blocoRespostas() {
  const r = D.respostas;
  return `<section class="resp" id="respostas"><h2>Respostas prontas</h2><p>Para quando a conversa pede uma resposta que não está no cartão.</p>
  <div class="seg" role="tablist">${r.map((x, i) => `<button role="tab" aria-selected="${i === tema}" data-tema="${i}">${esc(x.tema)}</button>`).join('')}</div>
  ${r[tema].itens.map(([q, a]) => `<div class="par"><b>${q.startsWith('Paciente') ? esc(q) : '“' + esc(q) + '”'}</b><p data-txt>${esc(a)}</p><button class="mini" data-a="copiar">Copiar</button></div>`).join('')}</section>`;
}

function telaEquipe(p) {
  const urg = p.tarefas.some(t => t.nivel === 'agora' && est(t) === 'aberta');
  let h = `<h1>Bom dia, ${esc(p.nome)}</h1><p class="sub">${esc(urg ? p.sub : 'O que não podia esperar já foi feito.')}</p>`;
  h += blocoStatus(p);
  for (const n of NIVEIS) {
    const it = p.tarefas.filter(t => t.nivel === n.id);
    if (!it.length) continue;
    const fe = it.filter(t => est(t) === 'feita').length;
    h += `<section id="n-${n.id}" class="niv n-${n.c}"><h2><span class="nv"><i></i>${n.l}</span><span class="cont">${fe === it.length ? 'tudo feito' : `${fe} de ${it.length}`}</span></h2><p>${n.d}</p>${it.map(t => tarefa(t, n.c)).join('')}</section>`;
  }
  return h + blocoRespostas();
}

const ST = { 'Agendado': 'brn', 'Confirmado': 'lil', 'Chegou': 'amb', 'Em atendimento': 'red', 'Finalizado': 'grn' };
function telaCarlos() {
  let h = `<h1>Ao vivo</h1><p class="sub">O que a equipe faz e o que acontece na clínica.</p>`;
  h += `<div class="resumo">${D.pessoas.filter(p => p.papel === 'equipe').map(p => {
    const f = faltam(p).length, ag = p.tarefas.filter(t => t.nivel === 'agora' && est(t) === 'aberta').length;
    const ad = p.tarefas.filter(t => est(t) === 'adiada').length;
    const ult = S.ev.filter(e => achar(e.id)[1] === p).pop();
    return `<a class="pl" href="#${p.id}"><div class="pl-h"><b>${esc(p.nome)}</b><span>${ult ? 'última ação ' + esc(ult.h) : 'nada marcado ainda'}</span></div>
    <div class="nums"><div><strong class="${ag ? 'tr' : ''}">${ag}</strong>para agora</div><div><strong>${f}</strong>para encerrar</div><div><strong class="${ad ? 'ta' : ''}">${ad}</strong>adiadas</div></div></a>`;
  }).join('')}</div>`;
  const ev = S.ev.slice().reverse();
  h += `<section><h2>O que foi feito<span class="cont">${ev.length ? ev.length + ' hoje' : ''}</span></h2>${ev.length ? `<ol class="linha">${ev.map(e => {
    const [t, p] = achar(e.id); if (!t) return '';
    const v = e.estado === 'feita' ? 'fez' : e.estado === 'adiada' ? 'adiou' : 'reabriu';
    return `<li class="ev-${e.estado}"><time>${esc(e.h)}</time><div><b>${esc(p.nome)} ${v}</b> ${esc(t.n)}: ${esc(t.x.charAt(0).toLowerCase() + t.x.slice(1))}${e.motivo ? `<span class="mot">${esc(e.motivo)}</span>` : ''}</div></li>`;
  }).join('')}</ol>` : '<p>Nada marcado ainda.</p>'}</section>`;
  h += `<section><h2>Na clínica agora<span class="cont">Faccia · exemplo</span></h2><p>Agenda de hoje com a etapa de cada paciente. Só leitura.</p><div class="agenda">${D.clinica.map(a => `<div class="ag"><time>${esc(a.h)}</time><div><b>${esc(a.n)}</b><span>${esc(a.tipo)}${a.pg ? ' · ' + esc(a.pg) : ''}</span></div><span class="st c-${ST[a.st] || 'brn'}">${esc(a.st)}</span></div>`).join('')}</div></section>`;
  return h;
}

function render() {
  const p = pessoa(aba);
  $('app').innerHTML = p.papel === 'dono' ? telaCarlos() : telaEquipe(p);
  document.title = `Plano do dia · ${p.nome}`;
  $('nav').innerHTML = D.pessoas.map(x => {
    let s = '';
    if (x.papel === 'equipe') { const f = faltam(x).length; s = `<span class="bad${f ? '' : ' ok'}">${f ? 'faltam ' + f : 'dia encerrado'}</span>`; }
    else s = `<span class="bad vivo">ao vivo</span>`;
    return `<a href="#${x.id}" class="${x.id === aba ? 'on' : ''}"><b>${esc(x.nome)}</b>${s}</a>`;
  }).join('');
  if (adiando) { const i = $('mot'); if (i && document.activeElement !== i) { i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); } }
}

// ---------- ações ----------
let tt;
function toast(m, festa) { const el = $('toast'); el.textContent = m; el.classList.toggle('festa', !!festa); el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('on'), 3200); }

function mudar(t, p, estado, mot) {
  const antesAgora = p.tarefas.filter(x => x.nivel === 'agora' && est(x) !== 'feita').length;
  const antesFalta = faltam(p).length;
  const h = agoraHM();
  if (estado === 'aberta') delete S.m[t.id]; else S.m[t.id] = { estado, h, motivo: mot };
  S.ev.push({ id: t.id, estado, h, motivo: mot });
  salvar();
  const y = scrollY; render(); scrollTo(0, y);
  if (estado !== 'feita') { if (estado === 'adiada') toast('Fica para amanhã. O Carlos vê o motivo.'); return; }
  const tk = document.querySelector(`.task[data-id="${t.id}"]`); tk?.classList.add('pulse');
  if (antesFalta && !faltam(p).length) return toast(`Dia encerrado, ${p.nome}. Obrigado 🌷`, true);
  if (antesAgora && t.nivel === 'agora' && !p.tarefas.some(x => x.nivel === 'agora' && est(x) !== 'feita')) return toast('O que era para agora está feito. Respira 🌷', true);
  toast(VIVAS[(t.id + S.ev.length) % VIVAS.length].replace('{n}', t.n));
}

function copiar(btn, alvo) {
  const txt = alvo.textContent, rot = btn.textContent;
  Promise.resolve().then(() => navigator.clipboard.writeText(txt)).then(() => {
    btn.textContent = 'Copiado ✓'; btn.classList.add('ok');
    setTimeout(() => { btn.textContent = rot; btn.classList.remove('ok'); }, 2200);
  }).catch(() => { const r = document.createRange(); r.selectNodeContents(alvo); const s = getSelection(); s.removeAllRanges(); s.addRange(r); btn.textContent = 'Selecionado: copie'; });
}

document.addEventListener('click', e => {
  const a = e.target.closest('[data-a]')?.dataset.a;
  if (a === 'zerar') { S = novoEstado(); salvar(); abertos.clear(); adiando = null; render(); toast('Demonstração recomeçada.'); return; }
  const tb = e.target.closest('[data-tema]');
  if (tb) { tema = Number(tb.dataset.tema); const y = scrollY; render(); scrollTo(0, y); return; }
  if (a === 'copiar') { const b = e.target.closest('button'); const alvo = b.closest('.par')?.querySelector('[data-txt]') || b.closest('.body').querySelector('.msg'); copiar(b, alvo); return; }
  const tk = e.target.closest('.task');
  if (!tk) return;
  const id = Number(tk.dataset.id), [t, p] = achar(id);
  if (!t) return;
  if (a === 'kommo') { toast('Na versão real, abre o card dela no Kommo.'); return; }
  if (a === 'marcar') { mudar(t, p, est(t) === 'feita' ? 'aberta' : 'feita'); return; }
  if (a === 'adiar') { adiando = id; motivo = ''; abertos.add(id); render(); return; }
  if (a === 'cancelar') { adiando = null; motivo = ''; render(); return; }
  if (a === 'hoje') { mudar(t, p, 'aberta'); return; }
  if (e.target.closest('.adiar')) return;
  if (e.target.closest('.row')) { tk.classList.toggle('open'); if (tk.classList.contains('open')) abertos.add(id); else abertos.delete(id); }
});
document.addEventListener('input', e => {
  if (e.target.id !== 'mot') return;
  motivo = e.target.value;
  e.target.closest('form').querySelector('[type=submit]').disabled = motivo.trim().length < 3;
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const id = Number(e.target.closest('.task')?.dataset.id), [t, p] = achar(id), m = motivo.trim();
  if (!t || m.length < 3) return;
  adiando = null; motivo = '';
  mudar(t, p, 'adiada', m);
});
function lerAba() { const h = location.hash.slice(1); aba = pessoa(h) ? h : 'renata'; }
addEventListener('hashchange', () => { lerAba(); abertos.clear(); adiando = null; render(); scrollTo(0, 0); });
lerAba();
render();
}
