// Tela do "Caminho até a consulta" (Carlos, 23/12): uma escadinha. Em cima, o que já foi dito; no degrau aceso, o que a
// pessoa disse agora e a resposta pronta; embaixo, as perguntas que podem vir e o que cada uma costuma trazer depois.
// Textos e regras em arvore-textos.js. O que é do aplicativo (tela, avisos, dados da ficha) chega de app.js por criarArvore.
window.criarArvore = function (app) {
const { $, esc, toast, copiar, nomeBonito, chaveG, ehPaciente, tarefaDe, itemDaFicha, algumaFolha, veuFora, fecharIA } = app;
const ARV = window.ARVORE, ARVK = 'kf-caminho', ARV_A_VISTA = 2;
const ICONE_ARVORE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.2V7.1M12 17.6c0-3.6-6.2-2.2-6.2-6.4M12 14.6c0-3 6.2-1.6 6.2-5.4"/><circle cx="5.8" cy="8.9" r="2.2"/><circle cx="12" cy="4.9" r="2.2"/><circle class="ch" cx="18.2" cy="7" r="2.2"/></svg>';
const ARV_SETA = '<svg class="arv-s" viewBox="0 0 9 15" aria-hidden="true"><path d="M1.5 1.5 7.5 7.5l-6 6"/></svg>';
const ARV_BAIXO = '<svg viewBox="0 0 11 7" aria-hidden="true"><path d="m1 1 4.5 4.5L10 1"/></svg>';
let arv = null, arvFoco = null;  // { n, k, tr, v, ini, det, todos, ver, edita, falta, livre, janela, modelo, dica }

// guardado neste aparelho até o fim do dia, como os ganchos: fechar a ficha não apaga a escadinha
function arvGuardados() { try { const g = JSON.parse(localStorage.getItem(ARVK)) || {}; return g.data === app.D?.data ? g.itens || {} : {}; } catch (e) { return {}; } }
function arvGuardar() {
  if (!arv.k) return;
  try { const it = arvGuardados(); if (arv.tr.length) it[arv.k] = { tr: arv.tr, v: arv.v }; else delete it[arv.k]; localStorage.setItem(ARVK, JSON.stringify({ data: app.D.data, itens: it })); } catch (e) {}
}
function arvLer(n) { const g = arvGuardados()[chaveG(n)]; return g && Array.isArray(g.tr) && g.tr.every(p => ARV.NOS[p.k]) ? g : null; }

// ---------- acesso na ficha ----------
function acessoArvore(n) {
  const g = arvLer(n), p = g?.tr[g.tr.length - 1];
  return `<button type="button" class="arv-ac" data-arv-abrir><span class="arv-ic">${ICONE_ARVORE}</span><span class="arv-ac-t"><b>Caminho até a consulta</b><small>${p ? `Parou em: ${esc(p.fala)}` : 'Resposta pronta e próximo passo'}</small></span>${ARV_SETA}</button>`;
}
function renderAcesso() { const el = $('arvac'); if (el && app.histAtual) el.innerHTML = ehPaciente(app.histAtual.n) ? acessoArvore(app.histAtual.n) : ''; }

// ---------- abrir e fechar ----------
// no: passo por onde começar (vindo de uma objeção); esp: dados da espera, com a janela de 24 h
function abrirArvore(n, no, esp) {
  n = n && ehPaciente(n) ? n : '';
  const g = n ? arvLer(n) : null, t = n ? tarefaDe(n)?.t : null, s = esp?.situacao;
  arv = { n, k: n ? chaveG(n) : '', tr: g?.tr || [], v: g?.v || {}, ini: false, det: '', todos: false, ver: -1, edita: false, falta: '', livre: false, gr: -1,
    janela: s?.janela || null, modelo: s?.modelo || '',
    // o que a ficha já registra, para a equipe consultar ao completar; nada é preenchido por suposição
    dica: [t?.s, s?.falado].filter(Boolean).join(' · ') };
  if (n && !arv.v.nome) arv.v.nome = nomeBonito(n).split(/\s+/)[0];
  arvFoco = document.activeElement;
  if (no && ARV.NOS[no] && arv.tr[arv.tr.length - 1]?.k !== no) arvAnda(no, falaDe(no)); else arvDesenha();
  const el = $('arv'); $('veu').hidden = false; el.hidden = false; el.scrollTop = 0;
  requestAnimationFrame(() => { $('veu').classList.add('on'); el.classList.add('on'); arvMira(false); });
  app.gotaJanela(el);
}
function falaDe(k) { for (const [, its] of ARV.INICIO) for (const i of its) if (i[1] === k) return i[0]; return ARV.NOS[k].f; }
function fecharArvore() {
  if (arv?.edita) arvLerCampos();
  const el = $('arv'); el.classList.remove('on'); arv = null; renderAcesso();
  const sozinha = $('hist').hidden && $('iaf').hidden && $('gav').hidden && $('folha').hidden;
  if (sozinha) veuFora();
  setTimeout(() => { if (arv) return; el.hidden = true; el.querySelector('#arvc').innerHTML = ''; if (!algumaFolha()) $('veu').hidden = true; }, 260);
  (arvFoco?.isConnected ? arvFoco : document.querySelector('[data-arv-abrir]'))?.focus({ preventScroll: true });
}

// ---------- desenho ----------
const arvTexto = m => m.replace(/\{(\w+)\}/g, (_, c) => arv.v[c] || `[${ARV.CAMPOS[c].r}]`).replace(/\?\./g, '?');
function arvMsg(m) {
  return esc(m).replace(/\{(\w+)\}/g, (_, c) => `<span role="button" tabindex="0" class="arv-cp${arv.v[c] ? ' ok' : ''}" data-v="campo" data-c="${c}" aria-label="${esc(ARV.CAMPOS[c].l)}: ${arv.v[c] ? esc(arv.v[c]) : 'completar'}">${esc(arv.v[c] || ARV.CAMPOS[c].r)}</span>`).replace(/\?(<\/span>)\./g, '?$1');
}
const arvLista = (its, prev) => `<ul class="arv-l">${its.map(([t, k, s]) => {
  const pv = prev ? ARV.previsao(arv.tr, k) : [], sub = pv.length ? `Pode levar a ${pv.map(x => `“${x}”`).join(' ou ')}` : s && s !== 'fim' ? s : '';
  return `<li><button type="button" data-v="ir" data-k="${k}" data-fala="${esc(t)}"><span><b>${esc(t)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>${ARV_SETA}</button></li>`;
}).join('')}</ul>`;

function arvDegraus(ate) {
  if (!ate.length) return '';
  const corte = arv.todos ? 0 : Math.max(0, ate.length - ARV_A_VISTA);
  const mais = corte ? `<li class="arv-d" style="--d:0"><button type="button" class="arv-mais" data-v="todos">Ver ${corte > 1 ? `os ${corte} degraus anteriores` : 'o degrau anterior'}</button></li>` : '';
  const base = corte ? 1 : 0;
  return mais + ate.slice(corte).map((p, j) => {
    const i = corte + j, on = arv.ver === i;
    return `<li class="arv-d" style="--d:${Math.min(j + base, 3)}"><button type="button" class="arv-p" data-v="ver" data-i="${i}" aria-expanded="${on}"><b>${esc(p.fala)}</b><small>${esc(ARV.NOS[p.k].r)}</small></button>${on ? `<div class="arv-pv">${p.t ? `<p>${esc(p.t)}</p>` : ''}<button type="button" class="link" data-v="para" data-i="${i}">Voltar a este degrau</button></div>` : ''}</li>`;
  }).join('');
}
function arvPasso() {
  const p = arv.tr[arv.tr.length - 1], n = ARV.NOS[p.k], ant = arv.tr.slice(0, -1), corte = arv.todos ? 0 : Math.max(0, ant.length - ARV_A_VISTA);
  const d = Math.min(ant.length - corte + (corte ? 1 : 0), 3), campos = ARV.camposDe(p.m), falta = campos.some(c => !arv.v[c]);
  const fechada = arv.janela && !arv.janela.aberta && !arv.livre;
  const its = ARV.reacoes(arv.tr);
  const texto = !p.m ? '' : `<div class="arv-m"><div class="msg" id="arvmsg">${arvMsg(p.m)}</div>${fechada
    ? `<div class="arv-f"><b>A janela de 24 h está fechada</b><p>Esta mensagem ainda não chega. Envie primeiro o modelo${arv.modelo ? ` <strong>${esc(arv.modelo)}</strong>` : ' aprovado pela Meta'} e use este texto quando a pessoa responder.</p><button type="button" class="link lil" data-v="livre">A pessoa já respondeu</button></div>`
    : arv.edita ? arvForm(campos.filter(c => c !== 'nome' || arv.comNome || !arv.v.nome))
    : `<div class="acoes"><button type="button" class="copy" data-v="copiar">${falta ? 'Completar e copiar' : 'Copiar'}</button>${falta || !campos.some(c => c !== 'nome') ? '' : '<button type="button" class="link lil" data-v="editar">Trocar dados</button>'}</div>`}</div>`;
  return `<ol class="arv-e">${arvDegraus(ant)}<li class="arv-d agora" style="--d:${d}" aria-current="step">
    ${ant.length ? '<p class="arv-k">E então</p>' : '<p class="arv-k">Começou assim</p>'}<h3 tabindex="-1" id="arvh">${esc(p.fala)}</h3>
    ${n.al ? `<div class="arv-q amb"><b>Antes de responder</b>${esc(n.al)}</div>` : ''}${texto}
    ${n.g ? `<div class="arv-q lil"><b>O que fazer</b>${esc(n.g)}${p.k === 'modelo' && arv.modelo ? ` O sugerido para este caso é <strong>${esc(arv.modelo)}</strong>.` : ''}</div>` : ''}
    ${n.p ? `<div class="arv-b"><button type="button" data-v="det" data-d="p" aria-expanded="${arv.det === 'p'}">Por que funciona ${ARV_BAIXO}</button><button type="button" data-v="det" data-d="n" aria-expanded="${arv.det === 'n'}">Não dizer ${ARV_BAIXO}</button></div>${arv.det === 'p' ? `<p class="arv-t">${esc(n.p)}</p>` : arv.det === 'n' ? `<ul class="arv-t arv-n">${n.n.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}` : ''}
    ${n.a ? `<div class="arv-q grn"><b>${p.m ? 'Depois de enviar' : 'Para concluir'}</b>${esc(n.a)}</div>` : ''}</li>
    ${its.length ? `<li class="arv-d vem" style="--d:${Math.min(d + 1, 4)}"><p class="arv-k">${n.t ? esc(n.t) : 'O que pode vir agora'}</p>${arvLista(its, true)}</li>` : ''}</ol>`;
}
function arvForm(cs) {
  const hs = ['diaA', 'diaB', 'diaC', 'diaD'].filter(c => arv.v[c]).slice(-2).map(c => arv.v[c]);
  return `<form class="arv-fo" id="arvfo" autocomplete="off">${cs.map(c => `<div class="arv-c${arv.falta === c ? ' falta' : ''}"><label for="av-${c}">${esc(ARV.CAMPOS[c].l)}</label><small id="ad-${c}">${esc(ARV.CAMPOS[c].d)}</small>${c === 'queixa' && arv.dica ? `<small class="arv-di">Na ficha: ${esc(arv.dica)}</small>` : ''}${c === 'dia' && hs.length ? `<div class="arv-h">${hs.map(h => `<button type="button" data-v="hora" data-h="${esc(h)}">${esc(h)}</button>`).join('')}</div>` : ''}<input id="av-${c}" data-c="${c}" aria-describedby="ad-${c}" autocapitalize="${c === 'nome' ? 'words' : 'none'}" enterkeyhint="next" placeholder="${ARV.CAMPOS[c].ex ? `Ex.: ${esc(ARV.CAMPOS[c].ex)}` : ''}" value="${esc(arv.v[c] || '')}"></div>`).join('')}<div class="acoes"><button type="submit" class="copy">Copiar</button><button type="button" class="link lil" data-v="pronto">Fechar</button></div></form>`;
}
function arvInicio() {
  const nome = arv.v.nome;
  return `${arv.tr.length ? `<ol class="arv-e">${arvDegraus(arv.tr)}</ol>` : ''}<h3 class="arv-pg" tabindex="-1" id="arvh">O que ${nome ? esc(nome) : 'a pessoa'} disse${arv.tr.length ? ' agora' : ''}?</h3><p class="hist-sub">Toque na frase mais parecida. A cada resposta, a conversa desce um degrau.</p>
    <ul class="arv-as">${ARV.INICIO.map(([g, its, sub], i) => {
      // assunto de uma fala só abre direto; os outros mostram as falas ali mesmo
      if (its.length === 1) return `<li>${arvLista([[its[0][0], its[0][1], g !== its[0][0] ? g : '']], false)}</li>`;
      const on = arv.gr === i;
      return `<li class="arv-as-i${on ? ' on' : ''}"><button type="button" class="arv-as-b" data-v="grupo" data-i="${i}" aria-expanded="${on}"><span><b>${esc(g)}</b>${on ? '' : `<small>${esc(sub)}</small>`}</span>${ARV_BAIXO}</button>${on ? arvLista(its, false) : ''}</li>`;
    }).join('')}</ul>`;
}
function arvDesenha() {
  if (!arv) return;
  const vendo = arv.tr.length && !arv.ini;
  $('arvt').innerHTML = arv.tr.length ? `<button type="button" class="link" data-v="volta">Voltar um degrau</button><button type="button" class="link" data-v="zera">Recomeçar</button>` : '';
  $('arvt').hidden = !arv.tr.length;
  $('arvc').innerHTML = vendo ? arvPasso() : arvInicio();
}
// deixa à vista o degrau aceso e, logo acima, o último degrau, para a equipe não perder o fio
function arvMira(suave = true) {
  const el = $('arv'), h = $('arvh'); if (!h || !arv) return;
  const li = h.closest('.arv-d'), alvo = li?.previousElementSibling || li || (arv.tr.length ? h : null), topo = $('arvtopo').offsetHeight;
  const y = alvo ? el.scrollTop + alvo.getBoundingClientRect().top - el.getBoundingClientRect().top - topo - 10 : 0;
  el.scrollTo({ top: Math.max(0, y), behavior: suave && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  h.focus({ preventScroll: true });
}

// ---------- andar ----------
function arvAnda(k, fala) {
  if (k === 'inicio') { arv.ini = true; arv.gr = -1; arv.ver = -1; arv.livre = true; arvDesenha(); arvMira(); return; }
  const u = arv.tr[arv.tr.length - 1];
  // o degrau que fica guarda o texto como foi enviado
  if (u && u.m) u.t = arvTexto(u.m);
  const r = ARV.anda(arv.tr, arv.v, k, fala);
  // a pessoa voltou a falar depois do modelo: a janela de 24 h reabriu
  if (u && u.k === 'modelo' && !['pausa', 'segue'].includes(k)) arv.livre = true;
  Object.assign(arv, r, { ini: false, det: '', ver: -1, edita: false, falta: '', todos: false });
  arvGuardar(); arvDesenha();
  $('arvc').querySelector('.agora')?.classList.add('entra');
}
function arvPara(i) {  // deixa o degrau i aceso de novo, com os dados que ele tinha
  const cai = arv.tr[i + 1], v = cai?.antes || arv.v;
  arv.v = { ...v, nome: arv.v.nome || v.nome, ...(arv.v.queixa ? { queixa: arv.v.queixa } : {}) };
  Object.assign(arv, { tr: arv.tr.slice(0, i + 1), ini: false, det: '', ver: -1, edita: false, falta: '', todos: false });
  arvGuardar(); arvDesenha(); arvMira();
}
function arvArruma(c, x) {
  x = x.trim().replace(/\s+/g, ' ');
  if (c === 'nome') return nomeBonito(x);
  x = x.replace(/[.,;:!]+$/, '');  // entra no meio da frase: sem ponto no fim e com inicial minúscula
  return /^\S[^\sA-ZÀ-Ý]/.test(x) || /^[AEO] /.test(x) ? x[0].toLowerCase() + x.slice(1) : x;
}
function arvLerCampos() { $('arvfo')?.querySelectorAll('input').forEach(i => { const x = arvArruma(i.dataset.c, i.value); if (x) arv.v[i.dataset.c] = x; else delete arv.v[i.dataset.c]; }); arvGuardar(); }
function arvEditar(c) {
  const p = arv.tr[arv.tr.length - 1]; if (arv.edita) arvLerCampos();
  arv.edita = true; arv.falta = ''; arv.comNome = c === 'nome'; arvDesenha();
  const cs = ARV.camposDe(p.m), i = $('av-' + (c || cs.find(x => !arv.v[x]) || cs.find(x => x !== 'nome') || cs[0]));
  i?.focus({ preventScroll: true }); i?.closest('.arv-c').scrollIntoView({ block: 'center' });
}
function arvCopiar() { arvDesenha(); copiar($('arvc').querySelector('[data-v=copiar]'), $('arvmsg')); }

document.addEventListener('click', e => {
  if (e.target.closest('[data-arv-abrir]')) { const h = app.histAtual; abrirArvore(h?.n, null, app.gch?.esp); return; }
  const ob = e.target.closest('[data-arv-no]');
  if (ob) { const n = ob.dataset.arvN || app.iaCtx?.n || ''; if (!$('iaf').hidden) fecharIA(); abrirArvore(n, ob.dataset.arvNo, n ? itemDaFicha(null, n) : null); return; }
  const b = e.target.closest('#arv [data-v]'); if (!b || !arv) return;
  const d = b.dataset;
  if (d.v === 'fechar') fecharArvore();
  else if (d.v === 'ir') { arvAnda(d.k, d.fala); if (d.k !== 'inicio') arvMira(); }
  else if (d.v === 'ver') { const i = Number(d.i); arv.ver = arv.ver === i ? -1 : i; if (arv.edita) arvLerCampos(); arvDesenha(); $('arvc').querySelector(`[data-v=ver][data-i="${i}"]`)?.focus({ preventScroll: true }); }
  else if (d.v === 'grupo') {
    const i = Number(d.i); arv.gr = arv.gr === i ? -1 : i; arvDesenha();
    const b2 = $('arvc').querySelector(`[data-v=grupo][data-i="${i}"]`), el = $('arv'); b2.focus({ preventScroll: true });
    // o assunto que se abre fica com o título à vista, mesmo quando o de cima se fecha
    const y = b2.getBoundingClientRect().top - el.getBoundingClientRect().top - $('arvtopo').offsetHeight - 10;
    if (arv.gr === i && (y < 0 || b2.closest('li').getBoundingClientRect().bottom > innerHeight)) el.scrollBy({ top: y, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  else if (d.v === 'para') arvPara(Number(d.i));
  else if (d.v === 'todos') { arv.todos = true; arvDesenha(); $('arvc').querySelector('[data-v=ver]')?.focus({ preventScroll: true }); }
  else if (d.v === 'volta') { if (arv.ini) { arv.ini = false; arvDesenha(); arvMira(); } else if (arv.tr.length > 1) arvPara(arv.tr.length - 2); else { arv.v = { ...arv.tr[0].antes }; arv.tr = []; arvGuardar(); arvDesenha(); arvMira(); } }
  else if (d.v === 'zera') { const g = { tr: arv.tr, v: arv.v }, k = arv.k; arv.tr = []; arv.v = g.v.nome ? { nome: g.v.nome } : {}; arv.ini = false; arv.gr = -1; arv.edita = false; arvGuardar(); arvDesenha(); arvMira(); toast('Caminho recomeçado.', false, () => { if (arv?.k !== k) return; Object.assign(arv, g); arvGuardar(); arvDesenha(); arvMira(); }); }
  else if (d.v === 'det') { arv.det = arv.det === d.d ? '' : d.d; if (arv.edita) arvLerCampos(); arvDesenha(); $('arvc').querySelector(`[data-v=det][data-d=${d.d}]`)?.focus({ preventScroll: true }); }
  else if (d.v === 'livre') { arv.livre = true; arvDesenha(); $('arvc').querySelector('[data-v=copiar]')?.focus({ preventScroll: true }); }
  else if (d.v === 'campo') { if (!(arv.janela && !arv.janela.aberta && !arv.livre)) arvEditar(d.c); }
  else if (d.v === 'editar') arvEditar();
  else if (d.v === 'pronto') { arvLerCampos(); arv.edita = false; arvDesenha(); }
  else if (d.v === 'hora') { const i = $('av-dia'); i.value = d.h; i.dispatchEvent(new Event('input', { bubbles: true })); }
  else if (d.v === 'copiar') { ARV.camposDe(arv.tr[arv.tr.length - 1].m).some(c => !arv.v[c]) ? arvEditar() : arvCopiar(); }
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'arvfo') return;
  e.preventDefault(); arvLerCampos();
  const f = ARV.camposDe(arv.tr[arv.tr.length - 1].m).find(c => !arv.v[c]);
  if (f) { arvEditar(f); arv.falta = f; $('av-' + f).closest('.arv-c').classList.add('falta'); return; }
  arv.edita = false; document.activeElement?.blur(); arvCopiar();
});
// a mensagem se completa enquanto a equipe digita
document.addEventListener('input', e => {
  const i = e.target; if (!i.matches?.('#arvfo input')) return;
  const x = arvArruma(i.dataset.c, i.value); if (x) arv.v[i.dataset.c] = x; else delete arv.v[i.dataset.c];
  i.closest('.arv-c').classList.remove('falta'); $('arvmsg').innerHTML = arvMsg(arv.tr[arv.tr.length - 1].m);
});
document.addEventListener('keydown', e => {
  if (!arv) return;
  if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset?.v === 'campo') { e.preventDefault(); e.target.click(); }
  if (e.key === 'Enter' && e.target.matches('#arvfo input')) { const is = [...$('arvfo').querySelectorAll('input')], p = is[is.indexOf(e.target) + 1]; if (p) { e.preventDefault(); p.focus(); } }
  if (e.key === 'Tab') { const f = [...$('arv').querySelectorAll('button,input,[tabindex="0"]')].filter(x => x.offsetParent), u = f[f.length - 1]; if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); u.focus(); } else if (!e.shiftKey && document.activeElement === u) { e.preventDefault(); f[0].focus(); } }
});
return { ICONE_ARVORE, ARV_SETA, renderAcesso, abrirArvore, fecharArvore };
};
