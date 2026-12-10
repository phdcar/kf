// Protótipo do "segundo cérebro" · Clínica KF. Base visual do plano original; só demonstração (marcações ficam neste navegador).
{
const D = window.DEMO;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const VIVAS = ['Feito. Uma a menos na cabeça.', 'Pronto. {n} foi bem cuidada.', 'Isso. Ninguém ficou esperando.', 'Boa. Próxima.', 'Feito com carinho 🌷', '{n} agradece, mesmo sem saber.'];

// ---------- estado (fica neste navegador) ----------
const CHAVE = 'kf-proto-v7';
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
// prioridade: atrasadas (vinham de 1 ou 2 dias) > agora > hoje > pode esperar
const GRUPOS = [
  { id: 'atrasadas', l: 'Atrasadas', c: 'red', d: 'Eram para ontem ou antes. Resolva primeiro.', f: t => t.atraso },
  { id: 'agora', l: 'Agora', c: 'red', d: 'Não pode esperar.', f: t => !t.atraso && t.nivel === 'agora' },
  { id: 'hoje', l: 'Ainda hoje', c: 'amb', d: 'Antes de encerrar o dia.', f: t => !t.atraso && t.nivel === 'hoje' },
  { id: 'semana', l: 'Pode esperar', c: 'grn', d: 'Para esta semana, quando sobrar tempo.', f: t => !t.atraso && t.nivel === 'semana' },
];
const doGrupo = (p, g) => p.tarefas.filter(g.f);
const aberta = t => est(t) === 'aberta';
const faltam = p => p.tarefas.filter(t => t.nivel !== 'semana' && aberta(t));
const atrasadas = p => p.tarefas.filter(t => t.atraso && aberta(t));

let aba = 'renata', tema = 0, adiando = null, motivo = '';
// ---------- preferências (aparência, texto) ----------
const PK = 'kf-proto-prefs';
let P = { tema: 'auto', texto: 1 };
try { Object.assign(P, JSON.parse(localStorage.getItem(PK)) || {}); } catch (e) {}
const escuro = () => P.tema === 'dark' || (P.tema === 'auto' && (document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches));
function aplicarPrefs() {
  const r = document.documentElement;
  if (P.tema === 'auto') delete r.dataset.aparencia; else r.dataset.aparencia = P.tema;
  r.style.setProperty('--z', P.texto);
  document.querySelector('meta[name=theme-color]').content = escuro() ? '#17110e' : '#ffffff';
  for (const b of document.querySelectorAll('[data-tema-ui]')) b.setAttribute('aria-checked', b.dataset.temaUi === P.tema);
  for (const b of document.querySelectorAll('[data-texto]')) b.setAttribute('aria-checked', Number(b.dataset.texto) === P.texto);
}
const salvarPrefs = () => { try { localStorage.setItem(PK, JSON.stringify(P)); } catch (e) {} aplicarPrefs(); };
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', aplicarPrefs);
const abertos = new Set();
const gsel = {};   // gancho escolhido em cada cartão
const nomeF = n => (D.contatos[n] || [n])[0];
const lead = n => (D.contatos[n] || [])[1];
const cod = n => lead(n) ? `<button class="lead" data-lead="${lead(n)}" aria-label="Abrir o lead ${lead(n)} no Kommo">#${lead(n)}</button>` : '';
const dias = n => n > 1 ? `há ${n} dias` : 'desde ontem';

// ---------- cartão de tarefa (mesmo desenho do plano original) ----------
function tarefa(t, c) {
  const e = est(t), m = S.m[t.id] || {};
  const feita = e === 'feita', adiada = e === 'adiada';
  const cls = ['task', feita && 'done', adiada && 'adiada', abertos.has(t.id) && 'open'].filter(Boolean).join(' ');
  let selo = '';
  if (feita) selo = `<span class="hora">✓ ${esc(m.h)}</span>`;
  else if (adiada) selo = `<span class="hora am">amanhã</span>`;
  else if (t.atraso) selo = `<span class="atr${t.atraso > 1 ? ' forte' : ''}">${dias(t.atraso)}</span>`;
  else if (!['hoje', 'esta semana'].includes(t.prazo)) selo = `<span class="prazo">${esc(t.prazo)}</span>`;
  const extra = adiada && m.motivo ? `<span class="mot">${esc(m.motivo)}</span>` : '';
  let b = '';
  const chips = [...(t.tags || []).map(([a, k]) => `<span class="tag c-${esc(k)}">${esc(a)}</span>`)];
  if (t.casa) chips.push(`<span class="tag c-amb">🏠 Prioridade · ${esc(t.casa)}</span>`);
  if (t.vip) chips.push(`<span class="tag c-amb">⭐ VIP</span>`);
  b += chips.length ? `<div class="tags">${chips.join('')}</div>` : '';
  b += t.s ? `<p class="said">${esc(t.s)}</p>` : '';
  b += t.perfil ? `<p class="note">${esc(t.perfil)}</p>` : '';
  b += t.lista ? `<div class="nomes">${t.lista.map(x => t.m ? `<button data-nome="${esc(x)}">${esc(x)}</button>` : `<span>${esc(x)}</span>`).join('')}</div>` : '';
  let msg = t.m;
  if (t.ganchos) {
    const g = gsel[t.id] || 0; msg = t.ganchos[g][1];
    b += `<div class="ganchos" role="radiogroup" aria-label="Escolha o gancho">${t.ganchos.map(([l], k) => `<button role="radio" aria-checked="${k === g}" data-gancho="${k}">${String.fromCharCode(65 + k)} · ${esc(l)}</button>`).join('')}</div>`;
  }
  if (msg) b += `<div class="msg" data-txt>${esc(msg)}</div>`;
  b += `<div class="acoes">${msg ? '<button class="copy" data-a="copiar">Copiar</button>' : ''}<button class="link" data-a="ia-t">Perguntar à IA</button>${!feita && !adiada && adiando !== t.id ? '<button class="link" data-a="adiar">Deixar para amanhã</button>' : ''}${adiada ? '<button class="link" data-a="hoje">Voltar para hoje</button>' : ''}</div>`;
  if (t.se) b += `<ul class="if">${t.se.map(([q, a]) => `<li><b>Se disser:</b> ${esc(q)}<br><span data-txt>${esc(a)}</span></li>`).join('')}</ul>`;
  b += blocoConversa(t.n);
  b += t.nt ? `<p class="note">➜ ${esc(t.nt)}</p>` : '';
  b += t.w ? `<p class="warn">⚠ ${esc(t.w)}</p>` : '';
  if (adiando === t.id) b += `<form class="adiar"><label for="mot">Por que fica para amanhã?</label><div class="campo"><input id="mot" maxlength="200" autocomplete="off" enterkeyhint="done" placeholder="Ex.: ela pediu para falar amanhã" value="${esc(motivo)}"><button type="button" class="mic" data-mic="mot" aria-label="Falar em vez de digitar"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg></button></div><div class="acoes"><button class="copy" type="submit"${motivo.trim().length < 3 ? ' disabled' : ''}>Deixar para amanhã</button><button class="link" type="button" data-a="cancelar">Cancelar</button></div></form>`;
  return `<div class="${cls}" data-id="${t.id}"><div class="row"><button class="ck" data-a="marcar" aria-label="${feita ? 'Desmarcar' : 'Marcar como feito'}: ${esc(t.n)}"><i></i></button><div><div class="nm"><span class="dot d-${c}"></span>${esc(nomeF(t.n))}${t.casa ? ' <span class="ic" title="Prioridade">🏠</span>' : ''}${t.vip ? ' <span class="ic" title="VIP">⭐</span>' : ''}${selo}</div><div class="ctx">${cod(t.n)}${esc(t.x)}${extra}</div></div><div class="chev">›</div></div><div class="body">${b}</div></div>`;
}

// ---------- panorama: anel de feitas + um contador por prioridade ----------
const C40 = 2 * Math.PI * 40;
function anel(f, tot) {
  const pc = tot ? f / tot : 0;
  return `<div class="ring"><svg viewBox="0 0 92 92" aria-hidden="true"><circle cx="46" cy="46" r="40" fill="none" stroke="var(--line)" stroke-width="8"/><circle cx="46" cy="46" r="40" fill="none" stroke="var(--grn)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${C40 * pc} ${C40}" opacity="${pc ? 1 : 0}"/></svg><b><span>${f}/${tot}<small>resolvidas</small></span></b></div>`;
}
function chip(g, abertas, total, alvo) {
  const sos = g.id === 'atrasadas' && abertas;
  const l = abertas ? g.l : (g.id === 'atrasadas' ? 'Em dia' : g.l);
  return `<button class="chip c-${g.c}${sos ? ' sos' : ''}${abertas ? '' : ' zero'}" data-go="${alvo}"><span class="n">${abertas || '✓'}</span><span class="l">${esc(l)}</span></button>`;
}
function pano(p, alvo = id => 'g-' + id, comIA = true) {
  const tot = p.tarefas.length, f = p.tarefas.filter(t => est(t) !== 'aberta').length;
  const chips = GRUPOS.map(g => { const it = doGrupo(p, g); if (!it.length) return ''; return chip(g, it.filter(aberta).length, it.length, alvo(g.id)); }).join('');
  return `<div class="pano">${anel(f, tot)}<div class="chips">${chips}</div>${comIA ? IA_LINHA : ''}</div>`;
}
const IA_LINHA = `<button class="ia-btn" data-a="ia"><span class="ia-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg></span><span><b>Pergunte à IA</b><small>Cole o que a paciente respondeu e veja como conduzir.</small></span><span class="chev">›</span></button>`;

function frase(p) {
  const at = atrasadas(p).length, f = faltam(p).length;
  if (at) return `${at === 1 ? 'Uma paciente espera' : at + ' pacientes esperam'} desde ontem ou antes. Comece por ${at === 1 ? 'ela' : 'elas'}.`;
  if (!f) return `Tudo o que era de hoje está resolvido, ${p.nome}. Que dia 🌷`;
  return p.sub;
}

function secao(p, g) {
  const it = doGrupo(p, g); if (!it.length) return '';
  const ab = it.filter(aberta).length;
  const cont = ab ? `falta${ab > 1 ? 'm' : ''} ${ab}` : 'tudo resolvido';
  if (g.id === 'semana') return `<details class="espera" id="g-semana"${abertos.has('semana') ? ' open' : ''}><summary><span class="h2">${g.l}</span><span class="cont">${cont}</span><span class="chev">›</span></summary><p class="d">${g.d}</p>${it.map(t => tarefa(t, g.c)).join('')}</details>`;
  const sos = g.id === 'atrasadas';
  return `<section id="g-${g.id}" class="${sos ? 'sos-box' + (ab ? ' vivo' : ' ok') : ''}"><h2><span class="nv">${sos ? '<i class="pulso"></i>' : ''}${sos && !ab ? 'Atrasadas resolvidas' : g.l}</span><span class="cont">${cont}</span></h2><p>${sos && !ab ? 'Nada ficou para trás. Obrigado 🌷' : g.d}</p>${it.map(t => tarefa(t, g.c)).join('')}</section>`;
}



// ---------- promessas e conversa de cada paciente ----------
const conversa = n => (D.conversas || {})[n];
function blocoConversa(n) {
  const c = conversa(n); if (!c) return '';
  const resp = c.resp ? `<span class="ok-resp">Respondida hoje às ${esc(c.resp)}</span>` : (c.hoje && c.hoje.startsWith('Responder') ? `<span class="precisa">${esc(c.hoje)}</span>` : `<span class="resp-sem">${esc(c.hoje)}</span>`);
  return `<div class="conv"><div class="cv-h">${resp}</div><dl><dt>Falado</dt><dd>${esc(c.falado)}</dd><dt>Combinado</dt><dd>${esc(c.combinado)}</dd><dt>Falta</dt><dd>${esc(c.falta)}</dd></dl><p class="gancho"><b>Gancho para continuar</b>${esc(c.gancho)}</p></div>`;
}
function promessasHTML(quem) {
  const l = (D.promessas || []).filter(x => !quem || x.quem === quem);
  if (!l.length) return '';
  const abertas = l.filter(x => x.cumprida === false), ok = l.filter(x => x.cumprida === true), talvez = l.filter(x => x.cumprida === null);
  const linha = x => `<div class="pr ${x.cumprida === false ? 'nao' : x.cumprida ? 'ok' : 'tal'}"><span class="pr-s">${x.cumprida === false ? 'Não cumprida' : x.cumprida ? 'Cumprida' : 'Em aberto'}</span><div><b>${esc(nomeF(x.n))}</b>${cod(x.n)}${quem ? '' : dono(x.quem)}<div class="ctx">${esc(x.prometeu)} · prometido por ${esc(x.de)} em ${esc(x.feito)}${x.cumprida === false ? ` · prazo ${esc(x.ate)}` : ''}</div></div></div>`;
  return `<section id="promessas" class="${abertas.length ? 'sos-box vivo' : ''}"><h2><span class="nv">${abertas.length ? '<i class="pulso"></i>' : ''}Promessas</span><span class="cont">${abertas.length} não cumpridas</span></h2><p>O que foi prometido à paciente e ainda não foi feito.</p>${[...abertas, ...talvez, ...ok].map(linha).join('')}</section>`;
}


// ---------- sugestões dos agentes do Kommo (aprovar, nunca enviar sem aprovação) ----------
const TIPO_S = { entrada: 'Lead de entrada', resposta: 'Resposta pronta', etapa: 'Etapa do funil', tarefa: 'Tarefa de acompanhamento' };
function sugestoesHTML(quem) {
  const l = (D.sugestoes || []).filter(x => (!quem || x.quem === quem) && !(S.sug || {})[x.id]);
  if (!l.length) return `<section id="sugestoes"><h2>Sugestões do Kommo<span class="cont">nada pendente</span></h2><p>Os agentes do Kommo não têm nada para aprovar agora.</p></section>`;
  return `<section id="sugestoes"><h2>Sugestões do Kommo<span class="cont">${l.length} para aprovar</span></h2><p>Nada é enviado nem movido sem o seu “sim”.</p>${l.map(x => `<div class="sg" data-sg="${x.id}"><div class="sg-h"><span class="sg-t">${TIPO_S[x.tipo]}</span><b>${esc(nomeF(x.n))}</b>${cod(x.n)}${quem ? '' : dono(x.quem)}</div><div class="ctx">${esc(x.x)}</div>${x.msg ? `<div class="msg">${esc(x.msg)}</div>` : ''}${x.alt ? `<div class="ctx alt">Ou: ${esc(x.alt)}</div>` : ''}<div class="acoes"><button class="copy" data-a="sg-ok">${esc(x.acao)}</button><button class="link" data-a="sg-no">Recusar</button></div></div>`).join('')}</section>`;
}
function salesbotHTML() {
  return `<section id="kommo-carlos"><h2>Kommo, o que os agentes veem<span class="cont">só leitura</span></h2><p>Para você. A equipe não vê estes números.</p>${D.salesbot.map(x => `<div class="sb"><b>${esc(x.onde)}</b><div class="ctx">${esc(x.x)}</div></div>`).join('')}<div class="orig"><h3>Origens desta semana</h3><div class="ob"><span></span><span>Leads</span><span>1ª resposta</span><span>Conversão</span></div>${D.origens.map(o => `<div class="ob"><span>${esc(o.o)}</span><b>${o.leads}</b><b>${esc(o.t)}</b><b>${esc(o.conv)}</b></div>`).join('')}</div></section>`;
}


// ---------- radar: o que está lançado num sistema e não no outro (só para o Carlos) ----------
const TIPO_R = { codigo: 'Código fora do padrão', atencao: 'Atenção agora', saida: 'Saiu sem pagar', baixa: 'Baixa pendente', lancamento: 'Lançamento', valor: 'Valor', etapa: 'Etapa', duplicado: 'Duplicado', queixa: 'Queixa', promessa: 'Promessa' };
function radarHTML() {
  const l = (D.radar || []).filter(x => !(S.radarOk || {})[x.n + x.tipo]);
  if (!l.length) return `<section id="radar"><h2>Radar<span class="cont">nada em desencontro</span></h2><p>Kommo e Faccia batem.</p></section>`;
  return `<section id="radar" class="radar"><h2><span class="nv"><i class="pulso"></i>Radar</span><span class="cont">${l.length} para conferir</span></h2><p>Algo está lançado em um sistema e falta no outro. Quem ajusta é a equipe.</p>${l.map(x => `<div class="rd" data-rd="${esc(x.n + x.tipo)}"><div class="rd-h"><span class="rd-t">${TIPO_R[x.tipo]}</span><b>${esc(nomeF(x.n))}</b>${cod(x.n)}<span class="rd-p">${esc(x.por)}</span></div><div class="rd-g"><div><small>Kommo</small>${esc(x.kommo)}</div><div><small>Faccia</small>${esc(x.faccia)}</div></div><div class="acoes"><button class="copy" data-a="rd-ok">Ação: ${esc(x.acao)}</button><button class="link" data-a="rd-ignora">Já resolvido</button></div></div>`).join('')}</section>`;
}

// ---------- panorama além de hoje: pendentes (há quanto tempo), ontem e antes, próximos dias ----------
let pv = 'pend', soRem = false;
const pzAbertos = new Set();
const dono = q => q ? ` · ${esc(pessoa(q).nome)}` : '';
const hm = h => h.replace(':00', 'h').replace(':', 'h');
function msgProx(x) {
  const d = x.dia.split(', ')[1], pn = x.n;
  return x.remanejar ? `${pn}, precisei reorganizar a agenda da Dra. Kamila 🌷\nPosso mudar o seu horário de ${d}, ${hm(x.h)}? Me diz o que fica melhor para você.`
    : `${pn}, a Dra. Kamila te espera dia ${d}, às ${hm(x.h)} 🌷\nMe confirma aqui com um “sim”?`;
}
function itemPz(k, x, esq, quem, extra, podeTrazer) {
  const ab = pzAbertos.has(k), dest = S.traz?.[k];
  const m = x.m || (k[0] === 'x' ? msgProx(x) : '');
  let b = blocoConversa(x.n) + (m ? `<div class="msg">${esc(m)}</div>` : '');
  b += `<div class="acoes">${m ? '<button class="copy" data-a="pz-copiar">Copiar</button>' : ''}<button class="link" data-a="conversa">Abrir conversa</button><button class="link" data-a="pz-ia">Perguntar à IA</button>`;
  if (podeTrazer) b += dest ? `<span class="trazida">✓ Na lista de hoje${quem ? '' : ' da ' + esc(pessoa(x.quem).nome)}</span>` : `<button class="link forte" data-a="trazer">${quem ? 'Trazer para hoje' : 'Pedir para ' + esc(pessoa(x.quem).nome) + ' hoje'}</button>`;
  b += `</div>`;
  return `<div class="pz${ab ? ' open' : ''}" data-pz="${k}"><div class="pz-r">${esq}<div><div class="pz-n"><b>${esc(nomeF(x.n))}</b>${quem ? '' : dono(x.quem)}</div><div class="ctx">${cod(x.n)}${extra}</div></div><span class="chev">›</span></div><div class="body pz-b">${b}</div></div>`;
}
function panorama(quem) {
  const meu = x => !quem || x.quem === quem;
  const pend = D.pendencias.map((x, i) => ['p' + i, x]).filter(([, x]) => meu(x)).sort((a, b) => b[1].dias - a[1].dias);
  const hist = D.historico.map((x, i) => ['h' + i, x]).filter(([, x]) => meu(x));
  const prox = D.proximos.map((x, i) => ['x' + i, x]).filter(([, x]) => meu(x));
  const rem = prox.filter(([, x]) => x.remanejar).length;
  const abas = [['pend', `Pendentes · ${pend.length}`], ['hist', 'Ontem e antes'], ['prox', 'Próximos']];
  let c = '';
  const porDia = (l, f) => { let out = '', d = ''; for (const [k, x] of l) { if (x.dia !== d) { d = x.dia; out += `<h4 class="dia">${esc(d)}</h4>`; } out += f(k, x); } return out; };
  if (pv === 'pend') c = pend.map(([k, x]) => itemPz(k, x, `<span class="idade${x.dias >= 7 ? ' velha' : x.dias >= 2 ? ' media' : ''}">${x.dias} dia${x.dias > 1 ? 's' : ''}</span>`, quem, `${esc(x.x)} · desde ${esc(x.desde)}`, true)).join('');
  if (pv === 'hist') c = porDia(hist, (k, x) => x.m ? itemPz(k, x, `<span class="res ${x.ok ? 'ok' : 'nao'}">${x.ok ? '✓' : '✕'}</span>`, quem, esc(x.x), !x.ok)
    : `<div class="pz"><div class="pz-r"><span class="res ok">✓</span><div><div class="pz-n"><b>${esc(x.n)}</b>${quem ? '' : dono(x.quem)}</div><div class="ctx">${esc(x.x)}</div></div><span></span></div></div>`);
  if (pv === 'prox') c = (rem ? `<button class="filtro${soRem ? ' on' : ''}" data-a="rem" aria-pressed="${soRem}">↔ Só quem aceita remanejar · ${rem}</button>` : '') +
    porDia(prox.filter(([, x]) => !soRem || x.remanejar), (k, x) => itemPz(k, x, `<time>${esc(x.h)}</time>`, quem, `${esc(x.tipo)}${x.st ? ` · <span class="pend">${esc(x.st)}</span>` : ''}${x.remanejar ? `<span class="rem">↔ Aceita remanejar · ${esc(x.remanejar)}</span>` : ''}`, false));
  return `<section id="panorama"><h2>Panorama<span class="cont">além de hoje</span></h2><p>Toque na paciente para falar com ela ou trazer para hoje.</p><div class="seg s3 pv" role="tablist">${abas.map(([k, l]) => `<button role="tab" aria-selected="${k === pv}" data-pv="${k}">${l}</button>`).join('')}</div><div class="pz-l">${c}</div></section>`;
}
const pzItem = k => ({ p: D.pendencias, h: D.historico, x: D.proximos }[k[0]] || [])[Number(k.slice(1))];
// pendência trazida para hoje vira tarefa de "Ainda hoje" na lista da pessoa
function sincronizarTrazidas() {
  for (const p of D.pessoas) p.tarefas = p.tarefas.filter(t => !t.trazida);
  for (const k of Object.keys(S.traz || {})) {
    const x = pzItem(k); if (!x) continue;
    pessoa(x.quem).tarefas.push({ id: (k[0] === 'p' ? 1000 : 2000) + Number(k.slice(1)), trazida: true, nivel: 'hoje', n: x.n, x: x.x + (x.dias ? ` · pendente há ${x.dias} dia${x.dias > 1 ? 's' : ''}` : ''), prazo: 'hoje', m: x.m, tags: [['Trazida do panorama', 'lil']] });
  }
}

function consulta(id, titulo, nota, corpo) {
  return `<details class="mais" id="${id}"${abertos.has(id) ? ' open' : ''}><summary><span><b>${titulo}</b><small>${nota}</small></span><span class="chev">›</span></summary><div class="mais-c">${corpo}</div></details>`;
}
function blocoManha(p) {
  const m = p.manha; if (!m) return '';
  const mx = Math.max(...m.linhas.map(([, n]) => n));
  return `${m.linhas.map(([l, n]) => `<div class="ml"><span>${esc(l)}</span><i><u style="width:${(100 * n / mx).toFixed(0)}%"></u></i><b>${n}</b></div>`).join('')}<p class="obj"><b>Objetivo do dia</b>${esc(m.objetivo)}</p>`;
}
const ST = { 'Agendado': 'brn', 'Confirmado': 'lil', 'Chegou': 'amb', 'Em atendimento': 'red', 'Finalizado': 'grn' };
const agendaHTML = () => `<div class="agenda">${D.clinica.map(a => `<div class="ag"><time>${esc(a.h)}</time><div><b>${esc(nomeF(a.n))}</b><span>${cod(a.n)}${esc(a.tipo)}${a.pg ? ' · ' + esc(a.pg) : ''}</span></div><span class="st c-${ST[a.st] || 'brn'}">${esc(a.st)}</span></div>`).join('')}</div>`;
function respostasHTML() {
  const r = D.respostas;
  return `<div class="seg" role="tablist">${r.map((x, i) => `<button role="tab" aria-selected="${i === tema}" data-tema="${i}">${esc(x.tema)}</button>`).join('')}</div><ul class="if">${r[tema].itens.map(([q, a]) => `<li><b>${q.startsWith('Paciente') ? esc(q) : 'Se disser: ' + esc(q)}</b><br><span data-txt>${esc(a)}</span> <button class="mini" data-a="copiar">Copiar</button>${avisoHTML(a)}</li>`).join('')}</ul>`;
}

let vista = 'fazer', vistaC = 'equipe';
// a próxima coisa a fazer: primeiro as atrasadas, depois o que é para agora
const proxima = p => { for (const g of GRUPOS.slice(0, 2)) { const t = doGrupo(p, g).find(aberta); if (t) return [t, g]; } return null; };
function heroi(p) {
  const pr = proxima(p);
  if (!pr) return `<article class="hero feito"><span class="hero-k">Tudo resolvido</span><h3>O que era de hoje já está feito.</h3><p>Que bom ter você por aqui, ${esc(p.nome)} 🌷</p></article>`;
  const [t, g] = pr, m = t.m || (t.ganchos ? t.ganchos[0][1] : '');
  const at = t.atraso ? `${dias(t.atraso)}` : (g.id === 'agora' ? 'agora' : 'hoje');
  return `<article class="hero ${g.c === 'red' ? 'urg' : ''}" data-hero="${t.id}"><span class="hero-k">Próxima · ${esc(at)}</span><h3>${esc(nomeF(t.n))}${cod(t.n)}</h3><p class="hero-x">${esc(t.x)}</p>${m ? `<p class="hero-m">${esc(m.split('\n')[0])}</p>` : ''}<div class="hero-a">${m ? '<button class="copy" data-a="copiar-hero">Copiar mensagem</button>' : ''}<button class="ghost" data-a="feito-hero" data-id="${t.id}">Feito</button><button class="link" data-a="abrir-hero">Abrir</button></div></article>`;
}
function contadores(p) {
  const v = GRUPOS.map(g => ({ g, n: doGrupo(p, g).filter(aberta).length }));
  const t = (g, n, rot) => `<button class="tile c-${g.c}${n ? '' : ' zero'}" data-vai="${g.id}"><span class="tile-n">${n || '✓'}</span><span class="tile-l">${esc(rot)}</span></button>`;
  const tot = p.tarefas.length, f = p.tarefas.filter(t => est(t) !== 'aberta').length;
  return `<div class="pano2">${anel(f, tot)}<div class="tiles">${t(GRUPOS[0], v[0].n, 'Atrasadas')}${t(GRUPOS[1], v[1].n, 'Agora')}${t(GRUPOS[2], v[2].n, 'Hoje')}${t(GRUPOS[3], v[3].n, 'Espera')}</div></div>`;
}
const ABAS = [['fazer', 'Fazer'], ['caixa', 'Caixa'], ['panorama', 'Panorama'], ['mais', 'Mais']];
const abas = (atual, lista, chave) => `<div class="abas" role="tablist" aria-label="Seções">${lista.map(([k, l]) => `<button role="tab" aria-selected="${k === atual}" data-${chave}="${k}">${l}</button>`).join('')}</div>`;
function telaEquipe(p) {
  const at = atrasadas(p).length, fl = faltam(p).length;
  let h = `<h1>Bom dia, ${esc(p.nome)}</h1><p class="sub">${esc(frase(p))}</p>`;
  h += heroi(p) + contadores(p) + abas(vista, ABAS, 'vista');
  if (vista === 'fazer') h += GRUPOS.map(g => secao(p, g)).join('') || '<p class="vazio">Nada aberto. Obrigado 🌷</p>';
  if (vista === 'caixa') h += sugestoesHTML(p.id) + promessasHTML(p.id);
  if (vista === 'panorama') h += panorama(p.id);
  if (vista === 'mais') {
    const m = p.manha, tot = m ? m.linhas.reduce((a, [, n]) => a + n, 0) : 0;
    if (m) h += consulta('x-manha', 'Abertura do dia', `${esc(m.titulo)}: ${tot} ${esc(m.unidade)}`, blocoManha(p));
    h += consulta('x-agenda', 'Agenda de hoje', `${D.clinica.length} pacientes · Faccia, só leitura`, agendaHTML());
    h += consulta('x-resp', 'Respostas prontas', 'Valor, medo, decisão, reclamação', respostasHTML());
    if (p.dica) h += consulta('x-dica', 'Dica do dia', esc(p.dica.t), `<p class="no">${esc(p.dica.no)}</p><p>${esc(p.dica.yes)}</p>`);
  }
  void at; void fl;
  return h;
}

function telaCarlos() {
  const eq = D.pessoas.filter(p => p.papel === 'equipe');
  const al = eq.flatMap(p => atrasadas(p).map(t => [t, p]));
  const primeiro = al[0];
  let h = `<h1>Ao vivo</h1><p class="sub">${al.length ? `${al.length} ${al.length > 1 ? 'coisas atrasadas' : 'coisa atrasada'} na equipe.` : 'A equipe está em dia.'}</p>`;
  h += `<article class="hero ${al.length ? 'urg' : 'feito'}"><span class="hero-k">${al.length ? 'Em alerta' : 'Em dia'}</span><h3>${al.length ? `${esc(nomeF(primeiro[0].n))}, de ${esc(primeiro[1].nome)}` : 'Nada atrasado'}</h3><p class="hero-x">${al.length ? esc(primeiro[0].x) : 'Quando algo atrasar, aparece aqui.'}</p><div class="hero-a">${al.length ? `<button class="copy" data-vista-c="panorama">Ver no panorama</button>` : ''}</div></article>`;
  h += radarHTML();
  h += abas(vistaC, [['equipe', 'Equipe'], ['clinica', 'Clínica'], ['panorama', 'Panorama']], 'vista-c');
  if (vistaC === 'equipe') {
    h += `<div class="cartas">${eq.map(p => {
      const ag = p.tarefas.filter(t => t.nivel === 'agora' && aberta(t)).length, ad = atrasadas(p).length, f = faltam(p).length;
      const ult = S.ev.filter(e => achar(e.id)[1] === p).pop();
      return `<a class="carta" href="#${p.id}"><b>${esc(p.nome)}</b><span>${ult ? 'última ação às ' + esc(ult.h) : 'nada marcado ainda'}</span><div class="cn"><i class="${ad ? 'r' : ''}">${ad}<small>atrasadas</small></i><i class="${ag ? 'r' : ''}">${ag}<small>agora</small></i><i>${f}<small>para encerrar</small></i></div></a>`;
    }).join('')}</div>`;
    h += promessasHTML(null);
  }
  if (vistaC === 'clinica') {
    h += `<section><h2>Na clínica agora<span class="cont">Faccia · exemplo</span></h2><p>Só leitura.</p>${agendaHTML()}</section>`;
    h += `<section><h2>Feito hoje<span class="cont">${S.ev.length ? S.ev.length + ' ações' : ''}</span></h2>${S.ev.length ? `<ol class="linha">${S.ev.slice().reverse().map(e => {
      const [t, p] = achar(e.id); if (!t) return '';
      const v = e.estado === 'feita' ? 'fez' : e.estado === 'adiada' ? 'adiou' : 'reabriu';
      return `<li class="ev-${e.estado}"><time>${esc(e.h)}</time><div><b>${esc(p.nome)} ${v}</b> ${esc(nomeF(t.n))}: ${esc(t.x.charAt(0).toLowerCase() + t.x.slice(1))}${e.motivo ? `<span class="mot">${esc(e.motivo)}</span>` : ''}</div></li>`;
    }).join('')}</ol>` : '<p>Nada marcado ainda.</p>'}</section>`;
    h += salesbotHTML();
  }
  if (vistaC === 'panorama') h += panorama(null);
  return h;
}

function render() {
  const p = pessoa(aba);
  $('app').innerHTML = p.papel === 'dono' ? telaCarlos() : telaEquipe(p);
  document.title = `Plano do dia · ${p.nome}`;
  $('nav').innerHTML = D.pessoas.map(x => {
    let s;
    if (x.papel === 'equipe') { const f = faltam(x).length, a = atrasadas(x).length; s = a ? `<span class="bad sos">${a} atrasada${a > 1 ? 's' : ''}</span>` : `<span class="bad${f ? '' : ' ok'}">${f ? f + ' a fazer' : 'dia encerrado'}</span>`; }
    else { const a = D.pessoas.reduce((n, y) => n + (y.papel === 'equipe' ? atrasadas(y).length : 0), 0); s = a ? `<span class="bad sos">${a} em alerta</span>` : `<span class="bad vivo">ao vivo</span>`; }
    return `<a href="#${x.id}" class="${x.id === aba ? 'on' : ''}"><b>${esc(x.nome)}</b>${s}</a>`;
  }).join('');
  if (adiando) { const i = $('mot'); if (i && document.activeElement !== i) { i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); } }
}
function abrirFolha() { $('veu').hidden = false; $('folha').hidden = false; requestAnimationFrame(() => { $('veu').classList.add('on'); $('folha').classList.add('on'); }); $('folha').querySelector('[aria-checked=true]')?.focus({ preventScroll: true }); }
function fecharFolha() { $('veu').classList.remove('on'); $('folha').classList.remove('on'); setTimeout(() => { $('veu').hidden = true; $('folha').hidden = true; }, 250); document.querySelector('.ajb').focus({ preventScroll: true }); }


// ---------- Alerta de pergunta fechada (resposta só sim ou não) ----------
function fechadaAviso(t) {
  const s = (t || '').trim();
  if (s.length < 3 || !/\?\s*$/.test(s)) return null;
  const abre = /^(voc[êe]|quer|pode|posso|vai|vou|tem|t[áa]|[ée]\b|est[áa]|faz|gostaria|consegue|sabe|sente|foi|ficou|vale|d[áa]|conseguiu|prefere|j[áa]|seria|ser[áa])\b/i;
  if (!abre.test(s)) return null;
  if (/\b(o que|como|qual|quais|quando|onde|quem|quanto|por que|porque|em que|que dia|que hor[aá]rio|que tipo)\b/i.test(s)) return null;
  const low = s.toLowerCase(); let ex = 'O que você acha disso?';
  if (/agend|hor[aá]rio|dia/.test(low)) ex = 'Qual dia e horário ficam melhor para você?';
  else if (/valor|pre[çc]o|custa|caro|investi/.test(low)) ex = 'O que você gostaria de entender sobre o valor?';
  else if (/marido|esposa|conversar|falar com/.test(low)) ex = 'O que você pensa em conversar com ele?';
  else if (/pensar|decid/.test(low)) ex = 'O que está pesando na sua decisão?';
  else if (/d[oó]i|dor/.test(low)) ex = 'O que mais te preocupa sobre a dor?';
  else if (/mostrar|ver |conhecer/.test(low)) ex = 'O que você gostaria de ver?';
  return { ex };
}
function avisoHTML(t) {
  const a = fechadaAviso(t);
  return a ? `<div class="aviso-fechada" role="status"><b>Pergunta fechada.</b> Ela pode responder só com sim ou não. Reescreva com o que, como ou qual, para a paciente falar mais.<br>Exemplo: <i>${esc(a.ex)}</i></div>` : '';
}
$('iaq').addEventListener('input', () => { $('iaaviso').innerHTML = avisoHTML($('iaq').value); });

// ---------- Pergunte à IA (conduta diante da resposta da paciente) ----------
const REGRAS = `Você é o assistente de conduta da Clínica KF (harmonização facial, Dra. Kamila Figueiredo, Horto Florestal, Salvador; clínica premium). Quem pergunta é da equipe: Renata (comercial: leads que nunca fecharam nada) ou Deise (recepção e gerente: quem já fez qualquer procedimento, orçamentos, pós e financeiro).
REGRAS QUE NUNCA SE QUEBRAM:
- Valor de tratamento pode ir por mensagem, nesta ordem: (1) explicar com clareza tudo o que a consulta com a Dra. Kamila entrega (1h30, análise completa do rosto, fotos, plano feito para ela); (2) passar uma faixa de investimento para ela ter noção, dizendo que varia muito de um rosto para outro (quem imagina pouco pode precisar de mais, e o contrário); (3) deixar claro, com elegância, que só a Dra. Kamila dá a palavra final. O objetivo é a própria paciente concluir que sem a consulta não adianta. Nunca valor fechado nem valor antes de explicar a consulta. A faixa quem escolhe é a Renata, pelo tipo de paciente, dentro de R$ 1.400 a R$ 8.000: escreva [valor menor] e [valor maior] para ela preencher. A consulta é R$ 300, paga antes de agendar.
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
- Palavras proibidas: "cara" (nem "cara de feita"), "se fizer sentido", "taxa", "lead", "a melhor", "fico à disposição". Nunca prometer resultado nem prazo de recuperação.
GANCHOS (para começar ou continuar a conversa; escolha um que use algo que a paciente já disse ou fez, nunca invente):
- Retomar um assunto que ela contou (um compromisso, uma viagem, algo da rotina): "Lembrei do que você me contou sobre [assunto]. Como ficou?"
- Depois da consulta: "Como foi ver o planejamento? Que dúvida ficou depois da consulta?"
- Quando ela quer pensar: "Sem pressa. Quando quiser retomar, eu fico por aqui. O que você gostaria de ver com mais calma?"
- Data ou evento que ela citou (aniversário, casamento, viagem): "Você comentou do [evento]. Como você imagina o tempo que tem até lá?"
- Caso parecido, só com autorização da paciente e sem dados pessoais: "Tenho um caso de alguém com um rosto parecido com o seu. O que você mais gostaria de ver nele?"
- Próximo passo com data, para poupar esforço: "Já deixo [dia e hora] reservado para você. Se preferir outro horário, me avisa."
- Nunca usar gancho falso, elogio exagerado nem "tudo bem por aí?" sem assunto.
REFERÊNCIAS PARA AS ABORDAGENS (use só as que servem ao caso e diga qual usou):
- Chris Voss (Never Split the Difference): rotular a emoção ("parece que...") e perguntas calibradas ("o que", "como").
- Neil Rackham (SPIN Selling): perguntas de implicação e de benefício dito por ela.
- Miller e Rollnick (Entrevista motivacional, OARS): pergunta aberta, afirmação, reflexão e resumo até ela dizer "é isso".
- Huang et al. (Harvard, 2017): perguntas de continuação com a palavra dela aumentam a simpatia.
- Cialdini (Influência): prova social e autoridade só com fatos reais da clínica, nunca inventados.
- Gollwitzer (plano se-então) e compromisso escrito: para confirmar consulta e reduzir falta.
- Método HEARD (ouvir, empatia, desculpas, resolver, entender a causa) e o padrão Ritz-Carlton (quem recebe a queixa é dona dela): para reclamação.
- Dixon e Toman (HBR 2010): poupar esforço da paciente, já mandar o próximo passo com data.
TOM: assertivo, educado, elegante, polido e firme. Firme quer dizer manter a regra (valor só em faixa e depois de explicar a consulta, sem desconto, consulta à parte) com gentileza, sem pedir desculpas por ela e sem pressionar.
Se faltar informação, diga o que perguntar à paciente. Não invente dados da paciente.`;
// Respostas prontas (objecoes.js): abrem na hora, sem esperar a IA.
const OBJ = window.OBJECOES || [];
const semAcento = x => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const primeiroNome = () => iaCtx ? String(nomeF(iaCtx.n)).split(' ')[0] : '[Nome]';
function acharObjecao(q) {
  const t = semAcento(q); let melhor = null, nota = 0;
  for (const o of OBJ) for (const f of o.falas) { const k = semAcento(f); if (t.includes(k) && k.length > nota) { melhor = o; nota = k.length; } }
  return melhor;
}
function mostrarPronta(o, achada) {
  const nome = primeiroNome();
  iaSel = o.recomendada || 0;
  mostrarIA({ ...o, pronta: true, achada, abordagens: o.abordagens.map(a => ({ ...a, mensagem: a.mensagem.replace(/\[Nome\]/g, nome) })) });
}
function prontasHTML() {
  const temas = [...new Set(OBJ.map(o => o.tema))];
  return `<details class="ia-pr"><summary>Respostas prontas para objeções <span>${OBJ.length}</span></summary>${temas.map(t => `<h5>${esc(t)}</h5><div class="ia-pr-l">${OBJ.filter(o => o.tema === t).map(o => `<button data-obj="${o.id}">${esc(o.titulo)}</button>`).join('')}</div>`).join('')}</details>`;
}
let iaCtx = null, iaCtl = null;
const sampleP = (window.claude && window.claude.use) ? window.claude.use('sample').catch(() => null) : Promise.resolve(null);
function abrirIA(t) {
  iaCtx = t || null;
  $('iactx').innerHTML = t ? `<div class="ia-ctx"><span>Sobre <b>${esc(nomeF(t.n))}</b>: ${esc(t.x)}</span><button class="link" data-a="ia-semctx" aria-label="Tirar a paciente do contexto">tirar</button></div>` : '';
  $('iaex').innerHTML = prontasHTML();
  $('iares').innerHTML = '';
  $('veu').hidden = false; $('iaf').hidden = false;
  requestAnimationFrame(() => { $('veu').classList.add('on'); $('iaf').classList.add('on'); $('iaq').focus({ preventScroll: true }); });
}
function fecharIA() { pararVoz(); iaCtl?.abort(); $('veu').classList.remove('on'); $('iaf').classList.remove('on'); setTimeout(() => { $('iaf').hidden = true; if ($('folha').hidden) $('veu').hidden = true; }, 250); }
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
    ${r.pronta ? `<p class="ia-av">Resposta pronta da KF${r.achada ? `, achada pelo que ela escreveu (“${esc(r.titulo)}”)` : ''}. Troque o que estiver entre colchetes antes de enviar.${r.achada ? ' <button class="link" data-a="ia-forcar">Pedir à IA uma versão para este caso</button>' : ''}</p>` : `<p class="ia-av">Sugestão da IA com as regras da KF. Leia antes de enviar.</p>`}</div>`;
}
async function perguntarIA(forcar) {
  const q = $('iaq').value.trim();
  if (q.length < 3) { $('iaq').focus(); return; }
  const o = forcar ? null : acharObjecao(q);
  if (o) { iaCtl?.abort(); mostrarPronta(o, true); return; }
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

// ---------- ações ----------
let tt, desfazer = null;
function toast(m, festa, undo) {
  const el = $('toast'); $('tmsg').textContent = m; el.classList.toggle('festa', !!festa);
  desfazer = undo || null; $('tdes').hidden = !undo;
  el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => { el.classList.remove('on'); desfazer = null; }, undo ? 5000 : 3200);
}
const redesenhar = () => { const y = scrollY; render(); scrollTo(0, y); };
function mudar(t, p, estado, mot) {
  const antesAt = atrasadas(p).length, antesFalta = faltam(p).length;
  const h = agoraHM(), antes = S.m[t.id] ? { ...S.m[t.id] } : null;
  const undo = () => { if (antes) S.m[t.id] = antes; else delete S.m[t.id]; S.ev.pop(); salvar(); redesenhar(); toast('Desfeito.'); };
  if (estado === 'aberta') delete S.m[t.id]; else S.m[t.id] = { estado, h, motivo: mot };
  S.ev.push({ id: t.id, estado, h, motivo: mot });
  salvar(); redesenhar();
  if (estado !== 'feita') { if (estado === 'adiada') toast('Fica para amanhã. O Carlos vê o motivo.', false, undo); return; }
  document.querySelector(`.task[data-id="${t.id}"]`)?.classList.add('pulse');
  try { navigator.vibrate?.(12); } catch (e) {}
  if (antesFalta && !faltam(p).length) return toast(`Dia encerrado, ${p.nome}. Obrigado 🌷`, true, undo);
  if (antesAt && !atrasadas(p).length) return toast('Nada mais atrasado. Respira 🌷', true, undo);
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
  const mb = e.target.closest('[data-mic]'); if (mb) { ditar(mb); return; }
  if (e.target.closest('#tdes')) { const f = desfazer; desfazer = null; f?.(); return; }
  if (a === 'ajustes') { abrirFolha(); return; }
  if (a === 'ia') { abrirIA(null); return; }
  if (a === 'ia-fechar') { fecharIA(); return; }
  if (a === 'ia-ir') { perguntarIA(); return; }
  if (a === 'ia-forcar') { perguntarIA(true); return; }
  const ob = e.target.closest('[data-obj]'); if (ob) { const o = OBJ.find(x => x.id === ob.dataset.obj); if (o) { $('iaq').value = o.titulo; e.target.closest('details').open = false; mostrarPronta(o, false); $('iares').scrollIntoView({ behavior: 'smooth', block: 'start' }); } return; }
  if (a === 'ia-semctx') { abrirIA(null); return; }
  if (a === 'ia-copiar') { copiar(e.target.closest('button'), $('iares').querySelector('.msg')); return; }
  const abb = e.target.closest('[data-ab]'); if (abb && iaR) { iaSel = Number(abb.dataset.ab); mostrarIA(iaR); return; }
  const ex = e.target.closest('[data-ex]'); if (ex) { $('iaq').value = ex.dataset.ex; $('iaq').focus(); return; }
  if (e.target.id === 'veu') { if (!$('iaf').hidden) fecharIA(); else fecharFolha(); return; }
  if (a === 'fechar') { fecharFolha(); return; }
  const tu = e.target.closest('[data-tema-ui]'); if (tu) { P.tema = tu.dataset.temaUi; salvarPrefs(); return; }
  const tx = e.target.closest('[data-texto]'); if (tx) { P.texto = Number(tx.dataset.texto); salvarPrefs(); return; }
  if (a === 'zerar') { S = novoEstado(); salvar(); sincronizarTrazidas(); pzAbertos.clear(); abertos.clear(); adiando = null; render(); toast('Demonstração recomeçada.'); return; }
  const ab = e.target.closest('[data-aba]'); if (ab) { location.hash = ab.dataset.aba; return; }
  const go = e.target.closest('[data-go]');
  if (go) { const el = $(go.dataset.go); if (el?.tagName === 'DETAILS') { el.open = true; abertos.add('semana'); } el?.scrollIntoView({ behavior: 'smooth' }); return; }
  const ld = e.target.closest('[data-lead]'); if (ld) { toast(`Na versão real, abre o lead #${ld.dataset.lead} no Kommo.`); return; }
  const pz = e.target.closest('[data-pz]');
  if (pz) {
    const k = pz.dataset.pz, x = pzItem(k);
    if (a === 'pz-copiar') { copiar(e.target.closest('button'), pz.querySelector('.msg')); return; }
    if (a === 'conversa') { toast(`Na versão real, abre a conversa da ${x.n} no Kommo, sem mostrar o telefone.`); return; }
    if (a === 'pz-ia') { abrirIA({ n: x.n, x: x.x + (x.dias ? `, pendente há ${x.dias} dias` : '') }); return; }
    if (a === 'trazer') { S.traz = S.traz || {}; S.traz[k] = x.quem; salvar(); sincronizarTrazidas(); redesenhar(); toast(aba === 'carlos' ? `Foi para a lista de hoje da ${pessoa(x.quem).nome}.` : 'Foi para a sua lista de hoje, em Ainda hoje.'); return; }
    if (e.target.closest('.pz-r')) { if (pzAbertos.has(k)) pzAbertos.delete(k); else pzAbertos.add(k); redesenhar(); }
    return;
  }
  if (a === 'rd-ok') { const x = e.target.closest('[data-rd]'); toast('Na versão real, abre o lançamento certo no Kommo ou no Faccia. Quem confirma é a equipe.'); return; }
  if (a === 'rd-ignora') { const k = e.target.closest('[data-rd]').dataset.rd; S.radarOk = S.radarOk || {}; S.radarOk[k] = true; salvar(); redesenhar(); return; }
  const vt = e.target.closest('[data-vista]'); if (vt) { vista = vt.dataset.vista; redesenhar(); return; }
  const vc = e.target.closest('[data-vista-c]'); if (vc) { vistaC = vc.dataset.vistaC; redesenhar(); return; }
  const vc2 = e.target.closest('[data-vista-c]') || e.target.closest('[data-vista-c2]');
  const vai = e.target.closest('[data-vai]'); if (vai) { vista = 'fazer'; redesenhar(); document.getElementById('g-' + vai.dataset.vai)?.scrollIntoView({ behavior: 'smooth' }); return; }
  if (a === 'feito-hero') { const id = Number(e.target.closest('button').dataset.id); const [t, p] = achar(id); mudar(t, p, 'feita'); return; }
  const hr = e.target.closest('[data-hero]');
  if (hr && (a === 'abrir-hero' || a === 'copiar-hero')) { const id = Number(hr.dataset.hero), [t] = achar(id); if (a === 'copiar-hero') { copiar(e.target.closest('button'), hr.querySelector('.hero-m') || hr); return; } vista = 'fazer'; abertos.add(id); redesenhar(); document.querySelector(`.task[data-id="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  const pb = e.target.closest('[data-pv]'); if (pb) { pv = pb.dataset.pv; redesenhar(); return; }
  if (a === 'sg-ok' || a === 'sg-no') { const sg = e.target.closest('[data-sg]'); const id = sg.dataset.sg; const x = D.sugestoes.find(y => y.id === id); S.sug = S.sug || {}; S.sug[id] = a === 'sg-ok' ? 'aprovada' : 'recusada'; salvar(); if (a === 'sg-ok' && x.msg) { copiar(e.target.closest('button'), sg.querySelector('.msg')); toast(`Copiada. Mande no WhatsApp, ou recuse se não for o caso.`); return; } redesenhar(); toast(a === 'sg-ok' ? 'Aprovada. Na versão real, o Kommo faz isso.' : 'Recusada. O agente aprende.', false); return; }
  if (a === 'rem') { soRem = !soRem; redesenhar(); return; }
  const tb = e.target.closest('[data-tema]'); if (tb) { tema = Number(tb.dataset.tema); redesenhar(); return; }
  if (a === 'copiar') { const b = e.target.closest('button'); const alvo = b.closest('li')?.querySelector('[data-txt]') || b.closest('.body').querySelector('.msg'); copiar(b, alvo); return; }
  const tk = e.target.closest('.task');
  if (!tk) return;
  const id = Number(tk.dataset.id), [t, p] = achar(id);
  if (!t) return;
  const nb = e.target.closest('[data-nome]');
  if (nb) { const txt = t.m.replace('[Nome]', nb.dataset.nome); Promise.resolve().then(() => navigator.clipboard.writeText(txt)).then(() => { nb.classList.add('ok'); toast(`Mensagem da ${nb.dataset.nome} copiada.`); }).catch(() => toast('Não deu para copiar aqui.')); return; }
  const gb = e.target.closest('[data-gancho]'); if (gb) { gsel[id] = Number(gb.dataset.gancho); redesenhar(); return; }
  if (a === 'ia-t') { abrirIA(t); return; }
  if (a === 'marcar') { mudar(t, p, est(t) === 'feita' ? 'aberta' : 'feita'); return; }
  if (a === 'adiar') { adiando = id; motivo = ''; abertos.add(id); render(); return; }
  if (a === 'cancelar') { adiando = null; motivo = ''; render(); return; }
  if (a === 'hoje') { mudar(t, p, 'aberta'); return; }
  if (e.target.closest('.adiar')) return;
  if (e.target.closest('.row')) { tk.classList.toggle('open'); if (tk.classList.contains('open')) abertos.add(id); else abertos.delete(id); }
});
document.addEventListener('toggle', e => { const d = e.target; if (d.tagName !== 'DETAILS') return; const k = d.id === 'g-semana' ? 'semana' : d.id; if (d.open) abertos.add(k); else abertos.delete(k); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('iaf').hidden) fecharIA(); else if (!$('folha').hidden) fecharFolha(); } if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && e.target.id === 'iaq') perguntarIA(); });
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
addEventListener('hashchange', () => { if (!$('iaf').hidden) fecharIA(); if (!$('folha').hidden) fecharFolha(); $('toast').classList.remove('on'); desfazer = null; lerAba(); abertos.clear(); adiando = null; render(); scrollTo(0, 0); });
aplicarPrefs();
sincronizarTrazidas();
lerAba();
render();
}
