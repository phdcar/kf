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

let aba = 'renata', tema = 0, adiando = null, motivo = '', busca = '';
// ---------- preferências (aparência, texto, foco) ----------
const PK = 'kf-proto-prefs';
let P = { tema: 'auto', texto: 1, foco: false };
try { Object.assign(P, JSON.parse(localStorage.getItem(PK)) || {}); } catch (e) {}
const escuro = () => P.tema === 'dark' || (P.tema === 'auto' && (document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches));
function aplicarPrefs() {
  const r = document.documentElement;
  if (P.tema === 'auto') delete r.dataset.aparencia; else r.dataset.aparencia = P.tema;
  r.style.setProperty('--z', P.texto);
  document.querySelector('meta[name=theme-color]').content = escuro() ? '#120d0b' : '#ffffff';
  for (const b of document.querySelectorAll('[data-tema-ui]')) b.setAttribute('aria-checked', b.dataset.temaUi === P.tema);
  for (const b of document.querySelectorAll('[data-texto]')) b.setAttribute('aria-checked', Number(b.dataset.texto) === P.texto);
  $('cFoco').checked = P.foco;
}
const salvarPrefs = () => { try { localStorage.setItem(PK, JSON.stringify(P)); } catch (e) {} aplicarPrefs(); };
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', aplicarPrefs);
const sem = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const abertos = new Set();
const gsel = {};   // gancho escolhido em cada cartão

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
  const chips = [...(t.tags || []).map(([a, k]) => `<span class="tag c-${esc(k)}">${esc(a)}</span>`)];
  if (t.casa) chips.push(`<span class="tag casa">🏠 Prioridade · ${esc(t.casa)}</span>`);
  if (t.vip) chips.push(`<span class="tag vip">⭐ VIP</span>`);
  b += chips.length ? `<div class="tags">${chips.join('')}</div>` : '';
  b += t.s ? `<p class="said">${esc(t.s)}</p>` : '';
  b += t.perfil ? `<p class="perfil"><b>Perfil</b>${esc(t.perfil)}</p>` : '';
  b += t.lista ? `<div class="nomes">${t.lista.map(x => t.m ? `<button data-nome="${esc(x)}">${esc(x)}</button>` : `<span>${esc(x)}</span>`).join('')}</div>` : '';
  let msg = t.m;
  if (t.ganchos) {
    const g = gsel[t.id] || 0; msg = t.ganchos[g][1];
    b += `<div class="ganchos" role="radiogroup" aria-label="Escolha o gancho">${t.ganchos.map(([l], k) => `<button role="radio" aria-checked="${k === g}" data-gancho="${k}">${String.fromCharCode(65 + k)} · ${esc(l)}</button>`).join('')}</div>`;
  }
  if (msg) b += `<div class="msg" data-txt>${esc(msg)}</div><div class="acoes"><button class="copy" data-a="copiar">Copiar mensagem</button><button class="link" data-a="ia-t">Perguntar à IA</button><button class="link" data-a="kommo">Kommo</button></div>`;
  else b += `<div class="acoes"><button class="link" data-a="kommo">Abrir no Kommo</button><button class="link" data-a="ia-t">Perguntar à IA</button></div>`;
  if (t.se) b += `<div class="se"><h4>Se ela disser</h4>${t.se.map(([q, a]) => `<div class="par"><b>“${esc(q)}”</b><p data-txt>${esc(a)}</p><button class="mini" data-a="copiar">Copiar</button></div>`).join('')}</div>`;
  b += t.nt ? `<p class="note">${esc(t.nt)}</p>` : '';
  b += t.w ? `<p class="warn">${esc(t.w)}</p>` : '';
  if (!feita && !adiada && adiando !== t.id) b += `<div class="acoes fim-acoes"><button class="link" data-a="adiar">Deixar para amanhã</button></div>`;
  if (adiada) b += `<div class="acoes fim-acoes"><button class="link" data-a="hoje">Voltar para hoje</button></div>`;
  if (adiando === t.id) b += `<form class="adiar"><label for="mot">Por que fica para amanhã?</label><input id="mot" maxlength="200" autocomplete="off" enterkeyhint="done" placeholder="Ex.: ela pediu para falar amanhã" value="${esc(motivo)}"><div class="acoes"><button class="copy" type="submit"${motivo.trim().length < 3 ? ' disabled' : ''}>Deixar para amanhã</button><button class="link" type="button" data-a="cancelar">Cancelar</button></div></form>`;
  return `<div class="${cls}" data-id="${t.id}" data-busca="${esc(sem(t.n + ' ' + t.x))}"><div class="row"><button class="ck" data-a="marcar" aria-label="${feita ? 'Desmarcar' : 'Marcar como feito'}: ${esc(t.n)}"><i></i></button><div class="tx"><div class="nm">${esc(t.n)}${t.casa ? '<span class="ic" title="Prioridade">🏠</span>' : ''}${t.vip ? '<span class="ic" title="VIP">⭐</span>' : ''}</div><div class="ctx">${esc(t.x)}${extra}</div></div><div class="dir">${selo}<span class="chev" aria-hidden="true">›</span></div></div><div class="body">${b}</div></div>`;
}

const ANEL = { agora: 52, hoje: 39, semana: 26 };
const CIRC = r => 2 * Math.PI * r;
let ultimo = {};   // progresso mostrado antes, para o anel andar em vez de saltar
function progresso(p) {
  const o = {};
  for (const n of NIVEIS) {
    const it = p.tarefas.filter(t => t.nivel === n.id);
    const fe = it.filter(t => est(t) === 'feita').length, ad = it.filter(t => est(t) === 'adiada').length;
    o[n.id] = { total: it.length, feitas: fe, adiadas: ad, falta: it.length - fe - ad, pc: it.length ? (fe + ad) / it.length : 0 };
  }
  return o;
}
function frase(p, g) {
  const f = g.agora.falta + g.hoje.falta;
  if (!f) return g.semana.falta ? `Dia encerrado, ${p.nome}. Se sobrar tempo, ${g.semana.falta} ${g.semana.falta > 1 ? 'oportunidades esperam' : 'oportunidade espera'} na semana.` : `Tudo feito, ${p.nome}. Que dia 🌷`;
  if (g.agora.falta) return g.agora.feitas ? `Bom ritmo. Falta${g.agora.falta > 1 ? 'm' : ''} ${g.agora.falta} no Agora.` : `Comece pelo Agora: ${g.agora.falta} ${g.agora.falta > 1 ? 'pessoas esperam' : 'pessoa espera'} você.`;
  return `O urgente está feito. Falta${g.hoje.falta > 1 ? 'm' : ''} ${g.hoje.falta} para encerrar o dia.`;
}
function blocoPainel(p) {
  const g = progresso(p), f = g.agora.falta + g.hoje.falta, antes = ultimo[p.id] || g;
  const aneis = NIVEIS.map(n => { const r = ANEL[n.id], C = CIRC(r);
    return `<circle cx="60" cy="60" r="${r}" class="trilho t-${n.c}"/><circle cx="60" cy="60" r="${r}" class="arco a-${n.c}" data-n="${n.id}" stroke-dasharray="${C * antes[n.id].pc} ${C}" opacity="${antes[n.id].pc ? 1 : 0}"/>`; }).join('');
  const linhas = NIVEIS.map(n => { const x = g[n.id]; if (!x.total) return '';
    const txt = x.falta ? `falta${x.falta > 1 ? 'm' : ''} ${x.falta}` : 'tudo feito';
    return `<button class="lv" data-go="n-${n.id}"><i class="d-${n.c}"></i><span class="lv-n">${n.id === 'semana' ? 'Semana' : n.l}</span><span class="lv-v${x.falta ? '' : ' ok'}">${txt}</span><span class="pontos" aria-hidden="true">${Array.from({ length: x.total }, (_, k) => `<b class="${k < x.feitas ? 'f' : k < x.feitas + x.adiadas ? 'a' : ''} p-${n.c}"></b>`).join('')}</span></button>`; }).join('');
  ultimo[p.id] = g;
  return `<div class="painel${f ? '' : ' fechado'}" role="group" aria-label="Andamento do dia: ${f ? f + ' para encerrar' : 'dia encerrado'}"><div class="aneis"><svg viewBox="0 0 120 120" aria-hidden="true">${aneis}</svg><div class="centro">${f ? `<b>${f}</b><span>falta${f > 1 ? 'm' : ''}</span>` : `<b class="ok">✓</b><span>pronto</span>`}</div></div><div class="lvs">${linhas}</div><p class="frase">${esc(frase(p, g))}</p></div>`;
}
function animarAneis(p) {
  const g = ultimo[p.id]; if (!g) return;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    for (const a of document.querySelectorAll('.arco')) { const r = ANEL[a.dataset.n], C = CIRC(r); const pc = g[a.dataset.n].pc; a.setAttribute('stroke-dasharray', `${C * pc} ${C}`); a.setAttribute('opacity', pc ? 1 : 0); }
  }));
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
  h += `<div class="cols"><aside class="lado">` + blocoPainel(p);
  if (!P.foco) h += blocoManha(p);
  h += IA_CARD + (P.foco ? '' : blocoDica(p).replace('class="tip"', 'class="tip so-pc"')) + `</aside><div class="principal">`;
  h += `<div class="ferr"><label class="busca"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg><input type="search" id="q" placeholder="Buscar paciente" autocomplete="off" enterkeyhint="search" value="${esc(busca)}" aria-label="Buscar paciente"></label><button class="foco${P.foco ? ' on' : ''}" data-a="foco" aria-pressed="${P.foco}">Foco</button></div>`;
  if (P.foco) h += `<p class="aviso-foco">Modo foco: só o que é para agora. <button class="link" data-a="foco">Ver tudo</button></p>`;
  h += `<p class="nada" id="nada" hidden>Ninguém com esse nome hoje.</p>`;
  for (const n of NIVEIS) {
    if (P.foco && n.id !== 'agora') continue;
    const it = p.tarefas.filter(t => t.nivel === n.id);
    if (!it.length) continue;
    const fe = it.filter(t => est(t) === 'feita').length;
    h += `<section id="n-${n.id}" class="niv n-${n.c}"><h2><span class="nv"><i></i>${n.l}</span><span class="cont">${fe === it.length ? 'tudo feito' : `${fe} de ${it.length}`}</span></h2><p>${n.d}</p>${it.map(t => tarefa(t, n.c)).join('')}</section>`;
  }
  if (!P.foco) h += blocoDica(p).replace('class="tip"', 'class="tip so-cel"') + blocoAgenda('Agenda de hoje', 'Quem vem hoje e em que etapa está. Só leitura.') + blocoRespostas();
  return h + `</div></div>`;
}

const IA_CARD = `<button class="ia-card" data-a="ia"><span class="ia-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg></span><span><b>Pergunte à IA</b><small>A paciente respondeu algo e você não sabe o que fazer? Cole aqui.</small></span><span class="chev" aria-hidden="true">›</span></button>`;
function blocoManha(p) {
  const m = p.manha; if (!m) return '';
  const tot = m.linhas.reduce((a, [, n]) => a + n, 0), mx = Math.max(...m.linhas.map(([, n]) => n));
  return `<div class="manha"><div class="mh"><span>${esc(m.titulo)}</span><b>${tot} ${esc(m.unidade)}</b></div>${m.linhas.map(([l, n]) => `<div class="ml"><span>${esc(l)}</span><i><u style="width:${(100 * n / mx).toFixed(0)}%"></u></i><b>${n}</b></div>`).join('')}<p class="obj"><b>Objetivo do dia</b>${esc(m.objetivo)}</p></div>`;
}
function blocoDica(p) {
  const d = p.dica; if (!d) return '';
  return `<div class="tip"><h3>Dica do dia: ${esc(d.t)}</h3><p class="no">${esc(d.no)}</p><p>${esc(d.yes)}</p></div>`;
}
function blocoAgenda(titulo, nota) {
  return `<section id="agenda"><h2>${titulo}<span class="cont">Faccia · exemplo</span></h2><p>${nota}</p><div class="agenda">${D.clinica.map(a => `<div class="ag"><time>${esc(a.h)}</time><div><b>${esc(a.n)}</b><span>${esc(a.tipo)}${a.pg ? ' · ' + esc(a.pg) : ''}</span></div><span class="st c-${ST[a.st] || 'brn'}">${esc(a.st)}</span></div>`).join('')}</div></section>`;
}

const ST = { 'Agendado': 'brn', 'Confirmado': 'lil', 'Chegou': 'amb', 'Em atendimento': 'red', 'Finalizado': 'grn' };
function telaCarlos() {
  let h = `<h1>Ao vivo</h1><p class="sub">O que a equipe faz e o que acontece na clínica.</p>`;
  h += `<div class="cols"><aside class="lado"><div class="resumo">${D.pessoas.filter(p => p.papel === 'equipe').map(p => {
    const f = faltam(p).length, ag = p.tarefas.filter(t => t.nivel === 'agora' && est(t) === 'aberta').length;
    const ad = p.tarefas.filter(t => est(t) === 'adiada').length;
    const ult = S.ev.filter(e => achar(e.id)[1] === p).pop();
    return `<a class="pl" href="#${p.id}"><div class="pl-h"><b>${esc(p.nome)}</b><span>${ult ? 'última ação ' + esc(ult.h) : 'nada marcado ainda'}</span></div>
    <div class="nums"><div><strong class="${ag ? 'tr' : ''}">${ag}</strong>para agora</div><div><strong>${f}</strong>para encerrar</div><div><strong class="${ad ? 'ta' : ''}">${ad}</strong>adiadas</div></div></a>`;
  }).join('')}</div></aside><div class="principal">`;
  const ev = S.ev.slice().reverse();
  h += `<section><h2>O que foi feito<span class="cont">${ev.length ? ev.length + ' hoje' : ''}</span></h2>${ev.length ? `<ol class="linha">${ev.map(e => {
    const [t, p] = achar(e.id); if (!t) return '';
    const v = e.estado === 'feita' ? 'fez' : e.estado === 'adiada' ? 'adiou' : 'reabriu';
    return `<li class="ev-${e.estado}"><time>${esc(e.h)}</time><div><b>${esc(p.nome)} ${v}</b> ${esc(t.n)}: ${esc(t.x.charAt(0).toLowerCase() + t.x.slice(1))}${e.motivo ? `<span class="mot">${esc(e.motivo)}</span>` : ''}</div></li>`;
  }).join('')}</ol>` : '<p>Nada marcado ainda.</p>'}</section>`;
  h += blocoAgenda('Na clínica agora', 'Agenda de hoje com a etapa de cada paciente. Só leitura.') + `</div></div>`;
  return h;
}

function render() {
  const p = pessoa(aba);
  $('app').innerHTML = p.papel === 'dono' ? telaCarlos() : telaEquipe(p);
  if (p.papel !== 'dono') animarAneis(p);
  filtrar();
  $('bnome').textContent = p.papel === 'dono' ? 'Ao vivo' : p.nome;
  const fb = p.papel === 'dono' ? '' : (faltam(p).length ? `faltam ${faltam(p).length}` : 'dia encerrado');
  $('bfalta').textContent = fb;
  observarTitulo();
  document.title = `Plano do dia · ${p.nome}`;
  $('nav').innerHTML = D.pessoas.map(x => {
    let s = '';
    if (x.papel === 'equipe') { const f = faltam(x).length; s = `<span class="bad${f ? '' : ' ok'}">${f ? 'faltam ' + f : 'dia encerrado'}</span>`; }
    else s = `<span class="bad vivo">ao vivo</span>`;
    return `<a href="#${x.id}" class="${x.id === aba ? 'on' : ''}"><b>${esc(x.nome)}</b>${s}</a>`;
  }).join('');
  if (adiando) { const i = $('mot'); if (i && document.activeElement !== i) { i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); } }
}

function filtrar() {
  const q = sem(busca.trim());
  let vis = 0;
  for (const tk of document.querySelectorAll('.task')) { const ok = !q || tk.dataset.busca.includes(q); tk.hidden = !ok; if (ok) vis++; }
  for (const sec of document.querySelectorAll('section.niv')) sec.hidden = !!q && !sec.querySelector('.task:not([hidden])');
  const nd = $('nada'); if (nd) nd.hidden = !q || vis > 0;
}
let obs;
function observarTitulo() {
  obs?.disconnect();
  const h1 = document.querySelector('h1'); if (!h1) return;
  obs = new IntersectionObserver(([e]) => $('barra').classList.toggle('on', !e.isIntersecting && e.boundingClientRect.top < 0));
  obs.observe(h1);
}
function abrirFolha() { $('veu').hidden = false; $('folha').hidden = false; requestAnimationFrame(() => { $('veu').classList.add('on'); $('folha').classList.add('on'); }); $('folha').querySelector('[aria-checked=true]')?.focus({ preventScroll: true }); }
function fecharFolha() { $('veu').classList.remove('on'); $('folha').classList.remove('on'); setTimeout(() => { $('veu').hidden = true; $('folha').hidden = true; }, 250); document.querySelector('.ajb').focus({ preventScroll: true }); }


// ---------- Pergunte à IA (conduta diante da resposta da paciente) ----------
const REGRAS = `Você é o assistente de conduta da Clínica KF (harmonização facial, Dra. Kamila Figueiredo, Horto Florestal, Salvador; clínica premium). Quem pergunta é da equipe: Renata (comercial: leads que nunca fecharam nada) ou Deise (recepção e gerente: quem já fez qualquer procedimento, orçamentos, pós e financeiro).
REGRAS QUE NUNCA SE QUEBRAM:
- Nunca dar preço de procedimento por mensagem. Tudo conduz à consulta presencial com a Dra. Kamila (consulta R$ 300, paga antes de agendar).
- A consulta não abate do procedimento ("não abate: é um atendimento completo à parte"). Nunca usar a palavra "taxa". Não prometer "12x sem juros". Desconto ou exceção só a Dra. Kamila ou a Deise autorizam.
- Nunca falar mal de outra clínica ou profissional.
- Sintoma, dor, inchaço, roxo ou qualquer queixa no pós: não orientar clinicamente; acolher, avisar a Dra. Angélica ou a Dra. Kamila e dar prazo de retorno no mesmo dia. Quem recebeu a queixa é dona dela até resolver.
- Reclamação: ouvir, mostrar empatia, pedir desculpas, dizer o que vai ser feito e até quando.
- Paciente da casa (já fez algum procedimento) que aparece para a Renata: agradecer e passar para a Deise.
JEITO DE ESCREVER A MENSAGEM:
- Começa com o primeiro nome da paciente e um gancho pessoal (a pré-visualização do WhatsApp mostra uns 70 caracteres). Nunca começar com "Bom dia, aqui é a Renata".
- Até 3 frases curtas, no máximo uns 220 caracteres; termina com uma pergunta aberta ("o que", "como"), nunca "por quê".
- Estrutura para objeção: acolher, resposta curta, pergunta aberta. Usar a palavra dela. "A decisão é sua" quando ela hesita.
- Tom caloroso e elegante, português do Brasil, sem gíria, 🌷 no fim de uma frase no máximo uma vez.
REFERÊNCIAS PARA AS ABORDAGENS (use só as que servem ao caso e diga qual usou):
- Chris Voss (Never Split the Difference): rotular a emoção ("parece que...") e perguntas calibradas ("o que", "como").
- Neil Rackham (SPIN Selling): perguntas de implicação e de benefício dito por ela.
- Miller e Rollnick (Entrevista motivacional, OARS): pergunta aberta, afirmação, reflexão e resumo até ela dizer "é isso".
- Huang et al. (Harvard, 2017): perguntas de continuação com a palavra dela aumentam a simpatia.
- Cialdini (Influência): prova social e autoridade só com fatos reais da clínica, nunca inventados.
- Gollwitzer (plano se-então) e compromisso escrito: para confirmar consulta e reduzir falta.
- Método HEARD (ouvir, empatia, desculpas, resolver, entender a causa) e o padrão Ritz-Carlton (quem recebe a queixa é dona dela): para reclamação.
- Dixon e Toman (HBR 2010): poupar esforço da paciente, já mandar o próximo passo com data.
TOM: assertivo, educado, elegante, polido e firme. Firme quer dizer manter a regra (sem preço por mensagem, sem desconto, consulta à parte) com gentileza, sem pedir desculpas por ela e sem pressionar.
Se faltar informação, diga o que perguntar à paciente. Não invente dados da paciente.`;
const EXEMPLOS = ['Achei caro.', 'Vou pensar e te falo.', 'Tenho medo de ficar artificial.', 'Meu marido não quer.', 'Dá para fazer sem consulta?', 'Estou com o rosto inchado.'];
let iaCtx = null, iaCtl = null;
const sampleP = (window.claude && window.claude.use) ? window.claude.use('sample').catch(() => null) : Promise.resolve(null);
function abrirIA(t) {
  iaCtx = t || null;
  $('iactx').innerHTML = t ? `<div class="ia-ctx"><span>Sobre <b>${esc(t.n)}</b>: ${esc(t.x)}</span><button class="link" data-a="ia-semctx" aria-label="Tirar a paciente do contexto">tirar</button></div>` : '';
  $('iaex').innerHTML = EXEMPLOS.map(x => `<button data-ex="${esc(x)}">${esc(x)}</button>`).join('');
  $('iares').innerHTML = '';
  $('veu').hidden = false; $('iaf').hidden = false;
  requestAnimationFrame(() => { $('veu').classList.add('on'); $('iaf').classList.add('on'); $('iaq').focus({ preventScroll: true }); });
}
function fecharIA() { iaCtl?.abort(); $('veu').classList.remove('on'); $('iaf').classList.remove('on'); setTimeout(() => { $('iaf').hidden = true; if ($('folha').hidden) $('veu').hidden = true; }, 250); }
function montarPergunta(q) {
  const p = pessoa(aba), t = iaCtx;
  let ctx = `Quem pergunta: ${p.nome}.`;
  if (t) ctx += `\nPaciente: ${t.n}. Situação: ${t.x}.${t.s ? ` Ela tinha dito: ${t.s}.` : ''}${t.perfil ? ` Perfil: ${t.perfil}` : ''}${t.casa ? ` Mora em ${t.casa}.` : ''}`;
  return `${REGRAS}\n\n${ctx}\nO que ela respondeu ou a situação: """${q}"""\n\nResponda SÓ com um JSON válido, sem texto fora dele, neste formato:\n{"conduta":"o que fazer agora, 1 ou 2 frases","abordagens":[{"nome":"nome curto da abordagem, 1 a 3 palavras","base":"referência usada, ex.: Voss, rotular a emoção","mensagem":"mensagem pronta para copiar e mandar no WhatsApp"}],"recomendada":0,"porque":"por que a abordagem recomendada tende a funcionar melhor aqui, 1 ou 2 frases simples","nao_diga":["frase a evitar","outra"],"proximo_passo":"o que registrar ou com quem falar depois, 1 frase"}\nDê 3 abordagens diferentes entre si (por exemplo: uma que acolhe a emoção, uma que faz pergunta de valor ou implicação, uma mais direta e firme). "recomendada" é o índice (0, 1 ou 2) da que você indicaria. Se não for caso de mandar mensagem (ex.: só registrar algo), devolva "abordagens": [].`;
}
let iaR = null, iaSel = 0;
function mostrarIA(r) {
  iaR = r; const ab = (r.abordagens || []).filter(x => x && x.mensagem);
  if (!ab.length && r.mensagem) ab.push({ nome: 'Sugestão', base: '', mensagem: r.mensagem });
  r.abordagens = ab;
  const rec = Math.min(Math.max(Number(r.recomendada) || 0, 0), Math.max(ab.length - 1, 0));
  if (iaSel >= ab.length) iaSel = rec;
  const nd = (r.nao_diga || []).filter(Boolean), a = ab[iaSel];
  $('iares').innerHTML = `<div class="ia-r">
    <h4>Conduta</h4><p>${esc(r.conduta)}</p>
    ${ab.length ? `<h4>Abordagens</h4><div class="ganchos ia-abs" role="radiogroup" aria-label="Escolha a abordagem">${ab.map((x, k) => `<button role="radio" aria-checked="${k === iaSel}" data-ab="${k}">${String.fromCharCode(65 + k)} · ${esc(x.nome)}${k === rec ? ' ★' : ''}</button>`).join('')}</div>
      ${a.base ? `<p class="ia-base">${iaSel === rec ? 'Recomendada · ' : ''}${esc(a.base)}</p>` : ''}
      <div class="msg" data-txt>${esc(a.mensagem)}</div><div class="acoes"><button class="copy" data-a="ia-copiar">Copiar mensagem</button></div>` : ''}
    ${r.porque ? `<h4>Por que a ★</h4><p>${esc(r.porque)}</p>` : ''}
    ${nd.length ? `<h4>Não diga</h4><ul class="nd">${nd.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${r.proximo_passo ? `<h4>Depois</h4><p>${esc(r.proximo_passo)}</p>` : ''}
    <p class="ia-av">Sugestão da IA com as regras da KF. Leia antes de enviar.</p></div>`;
}
async function perguntarIA() {
  const q = $('iaq').value.trim();
  if (q.length < 3) { $('iaq').focus(); return; }
  const sample = await sampleP;
  if (!sample) { $('iares').innerHTML = `<p class="ia-av">Aqui a IA não está disponível. Na versão da equipe ela responde pelo servidor da clínica, sem precisar de conta.</p>`; return; }
  iaCtl?.abort(); iaCtl = new AbortController();
  $('iago').disabled = true; $('iago').textContent = 'Pensando…';
  $('iares').innerHTML = `<div class="ia-load"><i></i><i></i><i></i></div>`;
  try {
    const out = await sample(montarPergunta(q), { signal: iaCtl.signal, cache: false, modelTier: 'default' });
    const txt = out.text || '', a = txt.indexOf('{'), z = txt.lastIndexOf('}');
    let r = null; try { r = JSON.parse(txt.slice(a, z + 1)); } catch (e) {}
    iaSel = r ? Math.max(0, Number(r.recomendada) || 0) : 0;
    if (r && r.conduta) mostrarIA(r); else $('iares').innerHTML = `<div class="ia-r"><p>${esc(txt)}</p></div>`;
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    $('iares').innerHTML = `<p class="ia-av">${e && e.code === 'rate_limited' ? 'Muitas perguntas seguidas. Espere um minuto e tente de novo.' : e && e.code === 'not_granted' ? 'A IA precisa da sua permissão para responder aqui.' : 'Não consegui responder agora. Tente de novo.'}</p>`;
  } finally { $('iago').disabled = false; $('iago').textContent = 'Ver conduta'; }
}

// ---------- ações ----------
let tt;
let desfazer = null;
function toast(m, festa, undo) {
  const el = $('toast'); $('tmsg').textContent = m; el.classList.toggle('festa', !!festa);
  desfazer = undo || null; $('tdes').hidden = !undo;
  el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => { el.classList.remove('on'); desfazer = null; }, undo ? 5000 : 3200);
}

function mudar(t, p, estado, mot) {
  const antesAgora = p.tarefas.filter(x => x.nivel === 'agora' && est(x) !== 'feita').length;
  const antesFalta = faltam(p).length;
  const h = agoraHM(), antes = S.m[t.id] ? { ...S.m[t.id] } : null;
  const undo = () => { if (antes) S.m[t.id] = antes; else delete S.m[t.id]; S.ev.pop(); salvar(); const y = scrollY; render(); scrollTo(0, y); toast('Desfeito.'); };
  if (estado === 'aberta') delete S.m[t.id]; else S.m[t.id] = { estado, h, motivo: mot };
  S.ev.push({ id: t.id, estado, h, motivo: mot });
  salvar();
  const y = scrollY; render(); scrollTo(0, y);
  if (estado !== 'feita') { if (estado === 'adiada') toast('Fica para amanhã. O Carlos vê o motivo.', false, undo); return; }
  const tk = document.querySelector(`.task[data-id="${t.id}"]`); tk?.classList.add('pulse');
  try { navigator.vibrate?.(12); } catch (e) {}
  if (antesFalta && !faltam(p).length) return toast(`Dia encerrado, ${p.nome}. Obrigado 🌷`, true, undo);
  if (antesAgora && t.nivel === 'agora' && !p.tarefas.some(x => x.nivel === 'agora' && est(x) !== 'feita')) return toast('O que era para agora está feito. Respira 🌷', true, undo);
  toast(VIVAS[(t.id + S.ev.length) % VIVAS.length].replace('{n}', t.n), false, undo);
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
  if (e.target.closest('#tdes')) { const f = desfazer; desfazer = null; f?.(); return; }
  if (a === 'ajustes') { abrirFolha(); return; }
  if (a === 'ia') { abrirIA(null); return; }
  if (a === 'ia-fechar') { fecharIA(); return; }
  if (a === 'ia-ir') { perguntarIA(); return; }
  if (a === 'ia-semctx') { abrirIA(null); return; }
  if (a === 'ia-copiar') { const b = e.target.closest('button'); copiar(b, $('iares').querySelector('.msg')); return; }
  const abb = e.target.closest('[data-ab]'); if (abb && iaR) { iaSel = Number(abb.dataset.ab); mostrarIA(iaR); return; }
  const ex = e.target.closest('[data-ex]'); if (ex) { $('iaq').value = ex.dataset.ex; $('iaq').focus(); return; }
  if (e.target.id === 'veu') { if (!$('iaf').hidden) fecharIA(); else fecharFolha(); return; }
  if (a === 'fechar') { fecharFolha(); return; }
  const tu = e.target.closest('[data-tema-ui]'); if (tu) { P.tema = tu.dataset.temaUi; salvarPrefs(); return; }
  const tx = e.target.closest('[data-texto]'); if (tx) { P.texto = Number(tx.dataset.texto); salvarPrefs(); return; }
  if (a === 'foco') { P.foco = !P.foco; salvarPrefs(); render(); scrollTo(0, 0); return; }
  if (a === 'zerar') { S = novoEstado(); salvar(); abertos.clear(); adiando = null; render(); toast('Demonstração recomeçada.'); return; }
  const go = e.target.closest('[data-go]');
  if (go) { $(go.dataset.go)?.scrollIntoView({ behavior: 'smooth' }); return; }
  const tb = e.target.closest('[data-tema]');
  if (tb) { tema = Number(tb.dataset.tema); const y = scrollY; render(); scrollTo(0, y); return; }
  if (a === 'copiar') { const b = e.target.closest('button'); const alvo = b.closest('.par')?.querySelector('[data-txt]') || b.closest('.body').querySelector('.msg'); copiar(b, alvo); return; }
  const tk = e.target.closest('.task');
  if (!tk) return;
  const id = Number(tk.dataset.id), [t, p] = achar(id);
  if (!t) return;
  const nb = e.target.closest('[data-nome]');
  if (nb) { const txt = t.m.replace('[Nome]', nb.dataset.nome); Promise.resolve().then(() => navigator.clipboard.writeText(txt)).then(() => { nb.classList.add('ok'); toast(`Mensagem da ${nb.dataset.nome} copiada.`); }).catch(() => toast('Não deu para copiar aqui.')); return; }
  const gb = e.target.closest('[data-gancho]'); if (gb) { gsel[id] = Number(gb.dataset.gancho); const y = scrollY; render(); scrollTo(0, y); return; }
  if (a === 'ia-t') { abrirIA(t); return; }
  if (a === 'kommo') { toast('Na versão real, abre o card dela no Kommo.'); return; }
  if (a === 'marcar') { mudar(t, p, est(t) === 'feita' ? 'aberta' : 'feita'); return; }
  if (a === 'adiar') { adiando = id; motivo = ''; abertos.add(id); render(); return; }
  if (a === 'cancelar') { adiando = null; motivo = ''; render(); return; }
  if (a === 'hoje') { mudar(t, p, 'aberta'); return; }
  if (e.target.closest('.adiar')) return;
  if (e.target.closest('.row')) { tk.classList.toggle('open'); if (tk.classList.contains('open')) abertos.add(id); else abertos.delete(id); }
});
document.addEventListener('change', e => { if (e.target.id === 'cFoco') { P.foco = e.target.checked; salvarPrefs(); render(); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('iaf').hidden) fecharIA(); else if (!$('folha').hidden) fecharFolha(); } if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && e.target.id === 'iaq') perguntarIA(); });
document.addEventListener('input', e => {
  if (e.target.id === 'q') { busca = e.target.value; filtrar(); return; }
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
addEventListener('hashchange', () => { if (!$('iaf').hidden) fecharIA(); if (!$('folha').hidden) fecharFolha(); $('toast').classList.remove('on'); desfazer = null; lerAba(); abertos.clear(); adiando = null; busca = ''; render(); scrollTo(0, 0); });
aplicarPrefs();
lerAba();
render();
}
