// Plano do dia · Clínica KF
// Desenho do protótipo aprovado (09 e 10/12) com dados reais: plano do dia no Supabase (chave pessoal ?k=...),
// agenda do Faccia e pendências do Kommo pela função kf-tarefas (só leitura), Pergunte à IA pelo servidor.
{
const CFG = window.KF;
const TZ = 'America/Bahia';
const $ = id => document.getElementById(id);
const MIC = id => `<button type="button" class="mic" data-mic="${id}" aria-label="Falar em vez de digitar"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg></button>`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MIC = id => `<button type="button" class="mic" data-mic="${id}" aria-label="Falar em vez de digitar"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg></button>`;
const VIVAS = ['Feito. Uma a menos na cabeça.', 'Pronto. {n} foi bem cuidada.', 'Isso. Ninguém ficou esperando.', 'Boa. Próxima.', 'Feito com carinho 🌷'];

// ---------- chave pessoal ----------
let chave = new URLSearchParams(location.search).get('k') || '';
try {
  if (chave) localStorage.setItem('kf-plano-chave', chave);
  else chave = localStorage.getItem('kf-plano-chave') || '';
} catch (e) {}

// ---------- preferências do aparelho (aparência e tamanho do texto) ----------
const PK = 'kf-plano-prefs';
let P = { tema: 'auto', texto: 1 };
try { Object.assign(P, JSON.parse(localStorage.getItem(PK)) || {}); } catch (e) {}
const escuro = () => P.tema === 'dark' || (P.tema === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
function aplicarPrefs() {
  const r = document.documentElement;
  if (P.tema === 'auto') delete r.dataset.aparencia; else r.dataset.aparencia = P.tema;
  r.style.setProperty('--z', P.texto);
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = escuro() ? '#0d0d0f' : '#f4f4f2';
  for (const b of document.querySelectorAll('[data-tema-ui]')) b.setAttribute('aria-checked', b.dataset.temaUi === P.tema);
  for (const b of document.querySelectorAll('[data-texto]')) b.setAttribute('aria-checked', Number(b.dataset.texto) === P.texto);
}
const salvarPrefs = () => { try { localStorage.setItem(PK, JSON.stringify(P)); } catch (e) {} aplicarPrefs(); };
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', aplicarPrefs);

// ---------- estado ----------
let D = null;            // resposta de tarefas_abrir
let F = null, fontesEm = 0;  // agenda do Faccia e pendências do Kommo
let aba = null, vista = 'fazer', vistaC = 'equipe', pv = 'atr';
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
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const dataCurta = s => { const [, m, d] = s.split('-'); return `${d}/${m}`; };
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const diaSemana = s => DIAS[new Date(s + 'T12:00:00Z').getUTCDay()];
const difDias = (a, b) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5);
const quando = n => n > 1 ? `há ${n} dias` : 'desde ontem';
function diaEncerrado() {
  if (!D) return false;
  if (D.data < D.hoje) return true;
  if (D.data > D.hoje) return false;
  return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ }) >= CFG.fechamento;
}

// ---------- modelo: tarefa do banco -> tarefa do desenho aprovado ----------
// Prioridade: Atrasadas (vieram de dias anteriores) > Agora > Ainda hoje > Pode esperar.
// O nível vem do item (dados.nivel) ou da cor do grupo do plano: vermelho = agora; lilás e amarelo = hoje; verde e marrom = pode esperar.
const NIVEL_COR = { red: 'agora', lil: 'hoje', amb: 'hoje', grn: 'semana', brn: 'semana' };
const GRUPOS = [
  { id: 'atrasadas', l: 'Atrasadas', c: 'red', d: 'Eram para ontem ou antes. Resolva primeiro.', f: t => t.atraso },
  { id: 'agora', l: 'Agora', c: 'red', d: 'Não pode esperar.', f: t => !t.atraso && t.nivel === 'agora' },
  { id: 'hoje', l: 'Ainda hoje', c: 'amb', d: 'Antes de encerrar o dia.', f: t => !t.atraso && t.nivel === 'hoje' },
  { id: 'semana', l: 'Pode esperar', c: 'grn', d: 'Para esta semana, quando sobrar tempo.', f: t => !t.atraso && t.nivel === 'semana' },
];
const pessoa = id => D.pessoas.find(p => p.id === id);
const souDono = () => D.eu.papel === 'dono';
const podeMarcar = p => p.id === D.eu.id;
function vis(t, p) {
  const d = t.dados || {};
  const g = (p.plano?.grupos || []).find(x => x.id === t.grupo) || {};
  const atraso = t.atrasada_de ? Math.max(1, difDias(D.data, t.atrasada_de)) : 0;
  return { ...d, id: t.id, raw: t, estado: t.estado, atraso, obrig: t.obrigatoria, nivel: d.nivel || NIVEL_COR[g.c] || 'hoje', tema: g.l || '' };
}
const lista = p => p.tarefas.map(t => vis(t, p));
const aberta = t => t.estado === 'aberta';
const doGrupo = (ts, g) => ts.filter(t => !t.obrig && g.f(t));
const faltam = p => lista(p).filter(t => (t.obrig || t.nivel !== 'semana') && aberta(t));
const atrasadas = p => lista(p).filter(t => t.atraso && aberta(t));
const acharV = id => { for (const p of D.pessoas) { const t = p.tarefas.find(x => x.id === id); if (t) return [vis(t, p), p]; } return []; };

// ---------- cartão de tarefa (mesmo desenho do plano original) ----------
function tarefa(t, c, p) {
  const feita = t.estado === 'feita', adiada = t.estado === 'adiada', marca = podeMarcar(p);
  const cls = ['task', feita && 'done', adiada && 'adiada', abertos.has(t.id) && 'open'].filter(Boolean).join(' ');
  let selo = '';
<<<<<<< HEAD
  const quem = souDono() && !marca && t.raw.marcado_por ? ` · ${esc(t.raw.marcado_por)}` : '';
  if (feita) selo = `<span class="hora">✓ ${hora(t.raw.marcado_em)}${quem}</span>`;
  else if (adiada) selo = `<span class="hora am">amanhã</span>`;
  else if (t.atraso) selo = `<span class="atr${t.atraso > 1 ? ' forte' : ''}">${quando(t.atraso)}</span>`;
  else if (t.h) selo = `<span class="prazo">${esc(t.h)}</span>`;
  const extra = (adiada && t.raw.motivo ? `<span class="mot">${esc(t.raw.motivo)}</span>` : '') + (t.atraso && t.motivo_ontem ? `<span class="mot">Ontem: ${esc(t.motivo_ontem)}</span>` : '');
  let b = '';
  const chips = [...(t.tags || []).map(([a, k]) => `<span class="tag c-${esc(k)}">${esc(a)}</span>`)];
  if (t.tema && !t.atraso) chips.unshift(`<span class="tag c-brn">${esc(t.tema)}</span>`);
  b += chips.length ? `<div class="tags">${chips.join('')}</div>` : '';
  b += t.s ? `<p class="said">${esc(t.s)}</p>` : '';
  b += t.i ? `<p class="note">${esc(t.i)}</p>` : '';
  if (t.m) b += `<div class="msg" data-txt>${esc(t.m)}</div>`;
  const bts = [];
  if (t.m) bts.push('<button class="copy" data-a="copiar">Copiar</button>');
  if (marca && !feita) bts.push('<button class="link lil" data-a="ia-t">Perguntar à IA</button>');
  if (marca && !feita && !adiada && adiando !== t.id) bts.push('<button class="link" data-a="adiar">Deixar para amanhã</button>');
  if (marca && adiada) bts.push('<button class="link" data-a="hoje">Voltar para hoje</button>');
  if (bts.length) b += `<div class="acoes">${bts.join('')}</div>`;
  if (t.se) b += `<ul class="if">${t.se.map(([q, a]) => `<li><b>Se disser:</b> ${esc(q)}<br><span data-txt>${esc(a)}</span> <button class="mini" data-a="copiar-se">Copiar</button></li>`).join('')}</ul>`;
  b += t.nt ? `<p class="note">➜ ${esc(t.nt)}</p>` : '';
  b += t.w ? `<p class="warn">⚠ ${esc(t.w)}</p>` : '';
  if (marca && adiando === t.id) b += `<form class="adiar"><label for="mot">Por que fica para amanhã?</label><div class="campo"><input id="mot" maxlength="200" autocomplete="off" enterkeyhint="done" placeholder="Ex.: ela pediu para falar amanhã" value="${esc(motivo)}">${MIC('mot')}</div><div class="acoes"><button class="copy" type="submit"${motivo.trim().length < 3 ? ' disabled' : ''}>Deixar para amanhã</button><button class="link" type="button" data-a="cancelar">Cancelar</button></div></form>`;
  return `<div class="${cls}" data-id="${t.id}"><div class="row"><button class="ck" data-a="marcar"${marca ? '' : ' disabled'} aria-label="${feita ? 'Desmarcar' : 'Marcar como feito'}: ${esc(t.n)}"><i></i></button><div><div class="nm"><span class="dot d-${c}"></span>${esc(t.n)}${selo}</div><div class="ctx">${t.lead ? `<a class="lead" href="https://kfclnc979.kommo.com/leads/detail/${encodeURIComponent(t.lead)}" target="_blank" rel="noopener">#${esc(t.lead)}</a>` : ''}${esc(t.x)}${extra}</div></div><div class="chev">›</div></div>${b ? `<div class="body">${b}</div>` : ''}</div>`;
=======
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
>>>>>>> origin/main
}

// ---------- panorama do topo: anel + contadores por prioridade ----------
const C40 = 2 * Math.PI * 40;
function anel(f, tot) {
  const pc = tot ? f / tot : 0;
  return `<div class="ring"><svg viewBox="0 0 92 92" aria-hidden="true"><circle cx="46" cy="46" r="40" fill="none" stroke="var(--line)" stroke-width="8"/><circle cx="46" cy="46" r="40" fill="none" stroke="var(--grn)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${C40 * pc} ${C40}" opacity="${pc ? 1 : 0}"/></svg><b><span>${f}/${tot}<small>resolvidas</small></span></b></div>`;
}
function contadores(p) {
  const ts = lista(p);
  const v = GRUPOS.map(g => doGrupo(ts, g).filter(aberta).length);
  const tile = (g, n, rot) => `<button class="tile c-${g.c}${n ? '' : ' zero'}${g.id === 'atrasadas' && n ? ' sos' : ''}" data-vai="${g.id}"><span class="tile-n">${n || '✓'}</span><span class="tile-l">${esc(rot)}</span></button>`;
  const f = ts.filter(t => !aberta(t)).length;
  return `<div class="pano2">${anel(f, ts.length)}<div class="tiles">${tile(GRUPOS[0], v[0], 'Atrasadas')}${tile(GRUPOS[1], v[1], 'Agora')}${tile(GRUPOS[2], v[2], 'Hoje')}${tile(GRUPOS[3], v[3], 'Espera')}</div></div>`;
}

// ---------- foco: a próxima coisa a fazer ----------
function proxima(p) {
  const ts = lista(p);
  for (const g of GRUPOS.slice(0, 3)) { const t = doGrupo(ts, g).find(aberta); if (t) return [t, g]; }
  const o = ts.find(t => t.obrig && aberta(t)); if (o) return [o, { id: 'encerrar', c: 'red' }];
  return null;
}
function heroi(p) {
  const pr = proxima(p);
  if (!pr) return `<article class="hero feito"><span class="hero-k">Tudo resolvido</span><h3>O que era de hoje já está feito.</h3><p>Que bom ter você por aqui, ${esc(p.nome)} 🌷</p></article>`;
  const [t, g] = pr, m = t.m || '';
  const at = t.atraso ? quando(t.atraso) : g.id === 'agora' ? 'agora' : g.id === 'encerrar' ? 'antes de encerrar' : 'hoje';
  const marca = podeMarcar(p);
  return `<article class="hero ${g.c === 'red' ? 'urg' : ''}" data-hero="${t.id}"><span class="hero-k">Próxima · ${esc(at)}</span><h3>${esc(t.n)}</h3><p class="hero-x">${esc(t.x)}</p>${m ? `<p class="hero-m">${esc(m.split('\n')[0])}</p>` : ''}<div class="hero-a">${m ? '<button class="copy" data-a="copiar-hero">Copiar mensagem</button>' : ''}${marca ? `<button class="ghost" data-a="feito-hero">Feito</button>` : ''}<button class="link" data-a="abrir-hero">Abrir</button></div></article>`;
}

function frase(p) {
  const at = atrasadas(p).length, f = faltam(p).length;
  if (at) return `${at === 1 ? 'Uma coisa espera' : at + ' coisas esperam'} desde ontem ou antes. Comece por ${at === 1 ? 'ela' : 'elas'}.`;
  if (p.tarefas.length && !f) return `Tudo o que era de hoje está resolvido, ${p.nome}. Que dia 🌷`;
  return p.plano?.sub || '';
}

function secao(p, g, ts) {
  const it = doGrupo(ts, g); if (!it.length) return '';
  const ab = it.filter(aberta).length;
  const cont = ab ? `falta${ab > 1 ? 'm' : ''} ${ab}` : 'tudo resolvido';
  if (g.id === 'semana') return `<details class="espera" id="g-semana" data-det="semana"${abertos.has('semana') ? ' open' : ''}><summary><span class="h2">${g.l}</span><span class="cont">${cont}</span><span class="chev">›</span></summary><p class="d">${g.d}</p>${it.map(t => tarefa(t, g.c, p)).join('')}</details>`;
  const sos = g.id === 'atrasadas';
  return `<section id="g-${g.id}" class="${sos ? 'sos-box' + (ab ? ' vivo' : ' ok') : ''}"><h2><span class="nv">${sos ? '<i class="pulso"></i>' : ''}${sos && !ab ? 'Atrasadas resolvidas' : g.l}</span><span class="cont">${cont}</span></h2><p>${sos && !ab ? 'Nada ficou para trás. Obrigado 🌷' : g.d}</p>${it.map(t => tarefa(t, g.c, p)).join('')}</section>`;
}

// faixa "Antes de encerrar o dia": enquanto houver obrigatória aberta, o dia não está encerrado
function blocoEncerrar(p, ts) {
  const ob = ts.filter(t => t.obrig);
  if (!ob.length) return '';
  const falta = ob.filter(t => t.estado !== 'feita').length, ok = !falta;
  return `<section class="fim${ok ? ' ok' : diaEncerrado() ? ' vivo' : ''}" id="g-encerrar"><div class="fim-h"><h2><span class="nv"><i class="pulso"></i>Antes de encerrar o dia</span></h2><span class="pill">${ok ? 'Pronto' : 'Não encerrado'}</span></div><p>${ok ? 'Tudo o que é obrigatório foi feito.' : 'Enquanto houver item aqui, o dia não está encerrado.'}</p>${ob.map(t => tarefa(t, 'red', p)).join('')}</section>`;
}

// "Em alerta": alertas do plano + pendências do Kommo paradas há 3 dias ou mais. Vermelho pulsa.
function pendDe(p) {
  const it = F?.pendencias?.itens || [];
  return p.papel === 'dono' ? it : it.filter(t => t.dono === p.id);
}
function alertasDe(p) {
  const al = [...(p.plano?.alertas || [])];
  const velhas = pendDe(p).filter(t => t.atraso >= 3).sort((a, b) => b.atraso - a.atraso);
  if (velhas.length) al.push({ c: 'red', n: `${velhas.length} pendência${velhas.length > 1 ? 's' : ''} do Kommo parada${velhas.length > 1 ? 's' : ''} há 3 dias ou mais`, x: velhas.slice(0, 3).map(t => t.lead ? t.lead.nome : t.texto).join(', ') + (velhas.length > 3 ? ' e outras. Veja no Panorama.' : '.'), go: 'panorama' });
  return al;
}
function blocoAlertas(p) {
<<<<<<< HEAD
  const al = alertasDe(p);
=======
  const al = [...(p.plano?.alertas || [])];
  // automático: pendências do Kommo paradas há 3 dias ou mais
  const velhas = pendDe(p).filter(t => t.atraso >= 3).sort((a, b) => b.atraso - a.atraso);
  if (velhas.length) {
    const nomes = velhas.slice(0, 3).map(t => t.lead ? t.lead.nome : t.texto).join(', ');
    al.push({ c: 'red', n: `${velhas.length} pendência${velhas.length > 1 ? 's' : ''} do Kommo parada${velhas.length > 1 ? 's' : ''} há 3 dias ou mais`, x: nomes + (velhas.length > 3 ? ' e outras. Veja em Pendências no Kommo.' : '.') });
  }
>>>>>>> origin/main
  if (!al.length) return '';
  const ord = { red: 0, amb: 1, lil: 2, grn: 3, brn: 4 };
  al.sort((a, b) => (ord[a.c] ?? 5) - (ord[b.c] ?? 5));
  const temRed = al.some(a => (a.c || 'red') === 'red');
  return `<section id="g-alerta" class="emalerta${temRed ? ' vivo' : ''}"><h2><span class="nv"><i class="pulso"></i>Em alerta</span><span class="cont">${al.length}</span></h2>${al.map(a => `<div class="al al-${esc(a.c || 'red')}"${a.go ? ` data-vista="${a.go}" role="button" tabindex="0"` : ''}><i></i><div><b>${esc(a.n)}</b><span>${esc(a.x)}</span></div></div>`).join('')}</section>`;
}

// ---------- panorama: pendências do Kommo (há quanto tempo) e agenda dos próximos dias ----------
const QUEM = { renata: 'Renata', deise: 'Deise', carlos: 'Carlos' };
function linhaPend(t, comDono) {
  const esq = t.atraso > 0 ? `<span class="idade${t.atraso >= 7 ? ' velha' : t.atraso >= 2 ? ' media' : ''}">${t.atraso} dia${t.atraso > 1 ? 's' : ''}</span>` : t.atraso === 0 ? `<time>${t.prazo ? hora(t.prazo) : 'hoje'}</time>` : `<time>${t.dia ? diaSemana(t.dia) + ' ' + dataCurta(t.dia) : '—'}</time>`;
  const nome = t.lead ? esc(t.lead.nome) : esc(t.texto);
  const cod = t.lead ? `<a class="lead" href="${esc(t.url)}" target="_blank" rel="noopener">#${t.lead.id}</a>` : '';
  const etapa = t.lead ? [t.lead.funil, t.lead.etapa].filter(Boolean).join(' · ') : '';
  return `<div class="pz"><div class="pz-r pz-s">${esq}<div><div class="pz-n"><b>${nome}</b>${comDono ? ` · ${esc(QUEM[t.dono] || t.dono)}` : ''}</div><div class="ctx">${cod}${t.lead ? esc(t.texto) : ''}${etapa ? ` · ${esc(etapa)}` : ''}</div></div><button class="link lil" data-pia="${t.id}" aria-label="Perguntar à IA sobre ${nome}">IA</button></div></div>`;
}
function linhaAg(a) {
  return `<div class="ag"><time>${esc(a.h)}</time><div><b>${esc(a.p || '—')}</b><span>${esc(a.tipo)}${a.pg ? ' · ' + esc(a.pg) : ''}</span></div>${a.st ? `<span class="st c-${a.st === 'confirmada' ? 'lil' : a.st === 'atendida' ? 'grn' : a.st === 'faltou' ? 'red' : a.st === 'em atendimento' ? 'amb' : 'brn'}">${esc(a.st)}</span>` : ''}</div>`;
}
function panorama(p) {
  if (!F) return `<section id="panorama"><h2>Panorama</h2><p>Lendo o Kommo e o Faccia…</p></section>`;
  const comDono = p.papel === 'dono';
  const it = pendDe(p);
  const atr = it.filter(t => t.atraso > 0).sort((a, b) => b.atraso - a.atraso);
  const hj = it.filter(t => t.atraso === 0);
  const fut = it.filter(t => t.atraso < 0).sort((a, b) => (a.prazo || '9').localeCompare(b.prazo || '9'));
  const ag = (F.agenda?.itens || []).filter(a => a.dia > F.agenda.hoje);
  const abas = [['atr', `Atrasadas · ${atr.length}`], ['hoje', `Hoje · ${hj.length}`], ['prox', 'Próximos dias']];
  let c = '';
  if (F.pendenciasErro && !F.pendencias) c = `<p>${esc(F.pendenciasErro)}</p>`;
  else if (pv === 'atr') c = atr.length ? atr.map(t => linhaPend(t, comDono)).join('') : '<p class="vazio-p">Nada atrasado no Kommo 🌷</p>';
  else if (pv === 'hoje') c = hj.length ? hj.map(t => linhaPend(t, comDono)).join('') : '<p class="vazio-p">Nada vence hoje no Kommo.</p>';
  else {
    const porDia = {};
    fut.forEach(t => (porDia[t.dia || '—'] = porDia[t.dia || '—'] || { k: [], a: [] }).k.push(t));
    ag.forEach(a => (porDia[a.dia] = porDia[a.dia] || { k: [], a: [] }).a.push(a));
    const ds = Object.keys(porDia).sort();
    c = ds.length ? ds.slice(0, 10).map(d => `<h4 class="dia">${d === '—' ? 'Sem prazo' : diaSemana(d) + ', ' + dataCurta(d)}</h4>${porDia[d].a.length ? `<div class="agenda">${porDia[d].a.map(linhaAg).join('')}</div>` : ''}${porDia[d].k.map(t => linhaPend(t, comDono)).join('')}`).join('') : '<p class="vazio-p">Nada marcado nos próximos dias.</p>';
  }
  const em = F.pendencias ? `Kommo às ${hora(F.pendencias.em)}` : '';
  return `<section id="panorama"><h2>Panorama<span class="cont">${esc(em)}</span></h2><p>Tarefas abertas no Kommo${comDono ? ' da equipe toda' : ''} e a agenda do Faccia. Toque no código para abrir o card.</p><div class="seg s3 pv" role="tablist">${abas.map(([k, l]) => `<button role="tab" aria-selected="${k === pv}" data-pv="${k}">${l}</button>`).join('')}</div><div class="pz-l">${c}</div>${pv === 'prox' ? '<p class="nota-f">A agenda é só leitura. Quem mexe nela é a Dra. Kamila, a Renata ou a Deise.</p>' : ''}</section>`;
}

// ---------- "Mais": agenda de hoje, respostas prontas, dica ----------
function consulta(id, titulo, nota, corpo) {
  return `<details class="mais" id="${id}" data-det="${id}"${abertos.has(id) ? ' open' : ''}><summary><span><b>${titulo}</b><small>${nota}</small></span><span class="chev">›</span></summary><div class="mais-c">${corpo}</div></details>`;
}
function agendaHoje() {
  if (!F?.agenda) return `<p>${esc(F?.agendaErro || 'Lendo o Faccia…')}</p>`;
  const it = F.agenda.itens.filter(a => a.dia === F.agenda.hoje);
  return it.length ? `<div class="agenda">${it.map(linhaAg).join('')}</div><p class="nota-f">Faccia, só leitura, às ${hora(F.agenda.em)}.</p>` : '<p>Nada marcado para hoje.</p>';
}
const nAgendaHoje = () => F?.agenda ? F.agenda.itens.filter(a => a.dia === F.agenda.hoje).length : null;
function blocoMais(p) {
  let h = '';
  const n = nAgendaHoje();
  h += consulta('x-agenda', 'Agenda de hoje', n == null ? 'Faccia, só leitura' : `${n} atendimento${n === 1 ? '' : 's'} · Faccia, só leitura`, agendaHoje());
  if (OBJ.length) {
    const temas = [...new Set(OBJ.map(o => o.tema))];
    h += consulta('x-resp', 'Respostas prontas', temas.slice(0, 4).join(', '), temas.map(t => `<h5 class="rt">${esc(t)}</h5><div class="ia-pr-l">${OBJ.filter(o => o.tema === t).map(o => `<button data-obj="${esc(o.id)}">${esc(o.titulo)}</button>`).join('')}</div>`).join(''));
  }
  const dica = p.plano?.dica;
  if (dica) h += consulta('x-dica', 'Dica do dia', esc(dica.t), `${dica.no ? `<p class="no">${esc(dica.no)}</p>` : ''}${dica.yes ? `<p>${esc(dica.yes)}</p>` : ''}`);
  return `<div class="consultar">${h}</div>`;
}

// ---------- telas ----------
const abasHTML = (atual, lista, chaveA) => `<div class="abas n${lista.length}" role="tablist" aria-label="Seções">${lista.map(([k, l]) => `<button role="tab" aria-selected="${k === atual}" data-${chaveA}="${k}">${l}</button>`).join('')}</div>`;
function listaDoDia(p) {
  const ts = lista(p);
  let h = '';
  if (D.data > D.hoje) h += `<p class="aviso">Este é o plano de amanhã.</p>`;
  h += blocoAlertas(p);
  h += GRUPOS.map(g => secao(p, g, ts)).join('');
  h += blocoEncerrar(p, ts);
  if (!ts.length) h += '<p class="vazio">O plano deste dia ainda não foi gravado.</p>';
  return h;
}
function telaEquipe(p) {
  const meu = p.id === D.eu.id;
  let h = `<h1>${esc(meu ? (p.plano?.titulo || 'Bom dia, ' + p.nome) : p.nome)}</h1><p class="sub">${esc(frase(p))}</p>`;
  if (!meu) h += `<p class="ver">Você está vendo a lista da ${esc(p.nome)} como ela vê. Só ela marca.</p>`;
  h += heroi(p) + contadores(p) + (meu ? IA_LINHA : '');
  const np = pendDe(p).filter(t => t.atraso >= 0).length;
  h += abasHTML(vista, [['fazer', 'Fazer'], ['panorama', `Panorama${np ? ` <span class="nb">${np}</span>` : ''}`], ['mais', 'Mais']], 'vista');
  if (vista === 'fazer') h += listaDoDia(p);
  if (vista === 'panorama') h += panorama(p);
  if (vista === 'mais') h += blocoMais(p);
  return h;
}
function cartas() {
  const eq = D.pessoas.filter(p => p.papel === 'equipe');
  const fim = diaEncerrado();
  return `<div class="cartas">${eq.map(p => {
    const ts = lista(p);
    const fe = ts.filter(t => t.estado === 'feita').length, ad = ts.filter(t => t.estado === 'adiada').length, ab = ts.filter(aberta).length;
    const at = atrasadas(p).length, ob = ts.filter(t => t.obrig && t.estado !== 'feita').length;
    const ult = p.tarefas.map(t => t.marcado_em).filter(Boolean).sort().pop();
<<<<<<< HEAD
    const k = pendDe(p), ka = k.filter(t => t.atraso > 0).length;
    return `<a class="carta" href="#${p.id}"><b>${esc(p.nome)}</b><span>${ult ? 'última ação às ' + hora(ult) : 'nada marcado ainda'}</span>
      <div class="cn"><i class="g">${fe}<small>feitas</small></i><i class="a">${ad}<small>adiadas</small></i><i class="${fim && ab ? 'r' : ''}">${ab}<small>${fim ? 'esquecidas' : 'em aberto'}</small></i></div>
      <div class="cl">${at ? `<span class="r">${at} atrasada${at > 1 ? 's' : ''}</span>` : '<span>em dia</span>'}${ts.some(t => t.obrig) ? ` · <span class="${ob ? 'r' : 'g'}">${ob ? `dia não encerrado (${ob})` : 'obrigatórias feitas'}</span>` : ''}${F?.pendencias ? ` · Kommo ${k.length}${ka ? ` (<span class="r">${ka} atrasada${ka > 1 ? 's' : ''}</span>)` : ''}` : ''}</div></a>`;
=======
    const w = n => c.total ? (100 * n / c.total).toFixed(1) : 0;
    return `<a class="pl" href="#${p.id}"><div class="pl-h"><b>${esc(p.nome)}</b><span>${ult ? 'última marcação ' + hora(ult) : 'nada marcado ainda'}</span></div>
      <div class="bar" aria-hidden="true"><i style="width:${w(c.feitas)}%;background:var(--grn)"></i><i style="width:${w(c.adiadas)}%;background:var(--amb)"></i></div>
      <div class="nums"><div><strong style="color:var(--grn)">${c.feitas}</strong>feitas</div><div><strong style="color:var(--amb)">${c.adiadas}</strong>adiadas</div><div><strong style="color:${fim ? 'var(--red)' : 'var(--ink)'}">${c.abertas}</strong>${fim ? 'esquecidas' : 'em aberto'}</div></div>
      ${(() => { const k = pendDe(p), a = k.filter(t => t.atraso > 0).length; return F?.pendencias ? `<div class="pl-k">Kommo: ${k.length} pendência${k.length === 1 ? '' : 's'}${a ? `, <span class="tx-red">${a} atrasada${a > 1 ? 's' : ''}</span>` : ''}</div>` : ''; })()}
      ${p.tarefas.some(t => t.obrigatoria) ? `<div class="pl-f ${ob ? 'no' : 'ok'}">${ob ? `Dia não encerrado: ${ob} obrigatória${ob > 1 ? 's' : ''} em aberto` : 'Obrigatórias feitas'}</div>` : ''}</a>`;
>>>>>>> origin/main
  }).join('')}</div>`;
}
function feitoHoje() {
  const ev = D.pessoas.filter(p => p.papel === 'equipe').flatMap(p => p.tarefas.filter(t => t.marcado_em).map(t => [t, p])).sort((a, b) => b[0].marcado_em.localeCompare(a[0].marcado_em));
  if (!ev.length) return '<p>Nada marcado ainda.</p>';
  return `<ol class="linha">${ev.map(([t, p]) => `<li class="ev-${t.estado}"><time>${hora(t.marcado_em)}</time><div><b>${esc(p.nome)} ${t.estado === 'feita' ? 'fez' : 'adiou'}</b> ${esc(t.dados?.n || '')}${t.dados?.x ? ': ' + esc(t.dados.x.charAt(0).toLowerCase() + t.dados.x.slice(1)) : ''}${t.motivo ? `<span class="mot">${esc(t.motivo)}</span>` : ''}</div></li>`).join('')}</ol>`;
}
function telaCarlos(p) {
  const eq = D.pessoas.filter(x => x.papel === 'equipe');
  const al = eq.flatMap(x => atrasadas(x).map(t => [t, x]));
  const kv = (F?.pendencias?.itens || []).filter(t => t.atraso >= 3).length;
  const primeiro = al[0];
  let h = `<h1>Ao vivo</h1><p class="sub">${al.length ? `${al.length} ${al.length > 1 ? 'coisas atrasadas' : 'coisa atrasada'} na equipe.` : 'A equipe está em dia.'}${kv ? ` ${kv} pendência${kv > 1 ? 's' : ''} do Kommo parada${kv > 1 ? 's' : ''} há 3 dias ou mais.` : ''}</p>`;
  h += `<article class="hero ${al.length || kv ? 'urg' : 'feito'}"><span class="hero-k">${al.length || kv ? 'Em alerta' : 'Em dia'}</span><h3>${primeiro ? `${esc(primeiro[0].n)}, da ${esc(primeiro[1].nome)}` : kv ? 'Pendências paradas no Kommo' : 'Nada atrasado'}</h3><p class="hero-x">${primeiro ? esc(primeiro[0].x) + ' · ' + quando(primeiro[0].atraso) : kv ? 'Veja quem está esperando no Panorama.' : 'Quando algo atrasar, aparece aqui.'}</p><div class="hero-a">${primeiro ? `<a class="copy" href="#${primeiro[1].id}">Ver a lista da ${esc(primeiro[1].nome)}</a>` : kv ? `<button class="copy" data-vista-c="panorama">Ver no panorama</button>` : ''}</div></article>`;
  h += IA_LINHA;
  h += abasHTML(vistaC, [['equipe', 'Equipe'], ['meu', 'Meu dia'], ['clinica', 'Clínica'], ['panorama', 'Panorama']], 'vista-c');
  if (vistaC === 'equipe') h += cartas();
  if (vistaC === 'meu') h += `<p class="sub meu">${esc(p.plano?.sub || '')}</p>` + contadores(p) + listaDoDia(p);
  if (vistaC === 'clinica') {
    h += `<section><h2>Na clínica hoje<span class="cont">Faccia, só leitura</span></h2>${agendaHoje()}</section>`;
    h += `<section><h2>Feito hoje pela equipe</h2>${feitoHoje()}</section>`;
  }
  if (vistaC === 'panorama') h += panorama(p);
  return h;
}

function render() {
  const p = pessoa(aba);
  if (!p) return;
<<<<<<< HEAD
  $('app').innerHTML = p.papel === 'dono' ? telaCarlos(p) : telaEquipe(p);
=======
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
>>>>>>> origin/main
  $('dia').textContent = dataLonga(D.data);
  document.title = `Plano do dia · ${p.nome}`;
  if (souDono()) {
    $('nav').hidden = false;
    document.body.classList.add('comnav');
    const ordem = [...D.pessoas.filter(x => x.papel === 'equipe'), ...D.pessoas.filter(x => x.papel === 'dono')];
    $('nav').innerHTML = ordem.map(x => {
      let s;
      if (x.papel === 'equipe') { const f = faltam(x).length, a = atrasadas(x).length; s = a ? `<span class="bad sos">${a} atrasada${a > 1 ? 's' : ''}</span>` : `<span class="bad${f ? '' : ' ok'}">${f ? f + ' a fazer' : 'dia encerrado'}</span>`; }
      else { const a = D.pessoas.reduce((n, y) => n + (y.papel === 'equipe' ? atrasadas(y).length : 0), 0); s = a ? `<span class="bad sos">${a} em alerta</span>` : `<span class="bad vivo">ao vivo</span>`; }
      return `<a href="#${x.id}" class="${x.id === aba ? 'on' : ''}"><b>${esc(x.nome)}</b>${s}</a>`;
    }).join('');
  }
  if (adiando) { const i = $('mot'); if (i && document.activeElement !== i) { i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); } }
}
const redesenhar = () => { const y = scrollY; render(); scrollTo(0, y); };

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
    if (ocupado) return;
    const primeira = !D;
    D = novo;
    ultimaCarga = Date.now();
    $('live').hidden = false; $('live').classList.remove('off'); $('live').lastChild.textContent = 'ao vivo';
    escolherAba();
    if (primeira) { render(); carregarFontes(); } else if (!adiando) redesenhar();
  } catch (e) {
    if (e.negado) { try { localStorage.removeItem('kf-plano-chave'); } catch (x) {} telaSemChave('Este link não vale mais. Peça um novo ao Carlos.'); return; }
    $('live').hidden = false; $('live').classList.add('off'); $('live').lastChild.textContent = 'sem conexão';
    if (!D) telaSemChave('Sem conexão com a internet. Tente de novo em instantes.');
    else if (!silencioso) toast('Sem conexão. Tentando de novo…');
  }
}
function escolherAba() {
  const h = location.hash.slice(1);
  aba = souDono() && pessoa(h) ? h : D.eu.id;
}
async function carregarFontes() {
  if (!chave || !D) return;
  try { F = await funcao({ acao: 'fontes' }); fontesEm = Date.now(); }
  catch (e) { if (!F) F = { agendaErro: 'Não consegui ler a agenda do Faccia agora.', pendenciasErro: 'Não consegui ler as pendências do Kommo agora.' }; }
  if (!adiando) redesenhar();
}
addEventListener('hashchange', () => { if (!D) return; if (!$('iaf').hidden) fecharIA(); if (!$('folha').hidden) fecharFolha(); escolherAba(); abertos.clear(); adiando = null; vista = 'fazer'; render(); scrollTo(0, 0); });
setInterval(() => { if (document.visibilityState === 'visible' && !adiando) carregar(true); }, CFG.atualizarSegundos * 1000);
setInterval(() => { if (document.visibilityState === 'visible') carregarFontes(); }, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (Date.now() - ultimaCarga > 5000) carregar(true);
  if (Date.now() - fontesEm > 5 * 60 * 1000) carregarFontes();
});

// ---------- marcar (com desfazer) ----------
let tt, desfazer = null;
function toast(m, festa, undo) {
  const el = $('toast'); $('tmsg').textContent = m; el.classList.toggle('festa', !!festa);
  desfazer = undo || null; $('tdes').hidden = !undo;
  el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => { el.classList.remove('on'); desfazer = null; }, undo ? 5000 : 3200);
}
async function mudar(id, estado, mot, semAviso) {
  const [, p] = acharV(id); const t = p?.tarefas.find(x => x.id === id);
  if (!t) return;
  const antesFalta = faltam(p).length, antesAt = atrasadas(p).length;
  const antes = { estado: t.estado, marcado_em: t.marcado_em, marcado_por: t.marcado_por, motivo: t.motivo };
  Object.assign(t, { estado, marcado_em: estado === 'aberta' ? null : new Date().toISOString(), marcado_por: estado === 'aberta' ? null : D.eu.nome, motivo: estado === 'adiada' ? mot : null });
  redesenhar();
  ocupado++;
  try {
    const r = await rpc('tarefas_marcar', { p_chave: chave, p_id: id, p_estado: estado, p_motivo: mot || null });
    Object.assign(t, r);
  } catch (e) {
    Object.assign(t, antes); redesenhar();
    toast(e.negado ? 'Este link não vale mais.' : 'Não salvou: confira a internet e toque de novo.');
    return;
  } finally { ocupado--; }
  if (semAviso) return;
  const undo = () => mudar(id, antes.estado, antes.motivo, true).then(() => toast('Desfeito.'));
  if (estado === 'adiada') return toast('Fica para amanhã. O Carlos vê o motivo.', false, undo);
  if (estado !== 'feita') return;
  document.querySelector(`.task[data-id="${id}"]`)?.classList.add('pulse');
  try { navigator.vibrate?.(12); } catch (e) {}
  if (antesFalta && !faltam(p).length) return toast(`Dia encerrado, ${p.nome}. Obrigado 🌷`, true, undo);
  if (antesAt && !atrasadas(p).length) return toast('Nada mais atrasado. Respira 🌷', true, undo);
  toast(VIVAS[(id + p.tarefas.length) % VIVAS.length].replace('{n}', (t.dados?.n || '').split(' ')[0] || 'Ela'), false, undo);
}
function copiar(btn, alvo) {
  if (!alvo) return;
  const txt = alvo.textContent, rot = btn.textContent;
  Promise.resolve().then(() => navigator.clipboard.writeText(txt)).then(() => {
    btn.textContent = 'Copiado ✓'; btn.classList.add('ok');
    setTimeout(() => { btn.textContent = rot; btn.classList.remove('ok'); }, 2200);
  }).catch(() => { const r = document.createRange(); r.selectNodeContents(alvo); const s = getSelection(); s.removeAllRanges(); s.addRange(r); btn.textContent = 'Selecionado: copie'; });
}

// ---------- Ajustes (aparência e tamanho do texto) ----------
function abrirFolha() { $('veu').hidden = false; $('folha').hidden = false; aplicarPrefs(); requestAnimationFrame(() => { $('veu').classList.add('on'); $('folha').classList.add('on'); }); $('folha').querySelector('[aria-checked=true]')?.focus({ preventScroll: true }); }
function fecharFolha() { $('veu').classList.remove('on'); $('folha').classList.remove('on'); setTimeout(() => { $('folha').hidden = true; if ($('iaf').hidden) $('veu').hidden = true; }, 250); document.querySelector('.ajb')?.focus({ preventScroll: true }); }

// ---------- Pergunte à IA ----------
const IA_LINHA = `<button class="ia-btn solo" data-a="ia"><span class="ia-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg></span><span><b>Pergunte à IA</b><small>Cole o que a paciente respondeu e veja como conduzir.</small></span><span class="chev">›</span></button>`;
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
  $('iactx').innerHTML = iaCtx ? `<div class="ia-ctx"><span>Sobre <b>${esc(iaCtx.n)}</b>${iaCtx.x ? ': ' + esc(iaCtx.x) : ''}</span><button class="link" data-a="ia-semctx">tirar</button></div>` : '';
  $('iaex').innerHTML = prontasHTML();
  $('iares').innerHTML = '';
  $('veu').hidden = false; $('iaf').hidden = false;
  requestAnimationFrame(() => { $('veu').classList.add('on'); $('iaf').classList.add('on'); $('iaq').focus({ preventScroll: true }); });
}
function fecharIA() {
  pararVoz(); iaCtl?.abort();
  $('veu').classList.remove('on'); $('iaf').classList.remove('on');
  setTimeout(() => { $('iaf').hidden = true; if ($('folha').hidden) $('veu').hidden = true; }, 250);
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
    ${ab.length ? `<h4>Abordagens</h4><div class="ganchos ia-abs" role="radiogroup" aria-label="Escolha a abordagem">${ab.map((x, k) => `<button role="radio" aria-checked="${k === iaSel}" data-ab="${k}">${String.fromCharCode(65 + k)} · ${esc(x.nome)}${k === rec ? ' ★' : ''}</button>`).join('')}</div>
      ${a.base ? `<p class="ia-base">${iaSel === rec ? 'Recomendada · ' : ''}${esc(a.base)}</p>` : ''}
      <div class="msg" id="iamsg">${esc(a.mensagem)}</div><div class="acoes"><button class="copy" data-a="ia-copiar">Copiar mensagem</button></div>` : ''}
    ${r.porque ? `<h4>Por que a ★</h4><p>${esc(r.porque)}</p>` : ''}
    ${nd.length ? `<h4>Não diga</h4><ul class="nd">${nd.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${r.proximo_passo ? `<h4>Depois</h4><p>${esc(r.proximo_passo)}</p>` : ''}
    ${r.pronta ? `<p class="ia-av">Resposta pronta da KF${r.achada ? `, achada pelo que ela escreveu (“${esc(r.titulo)}”)` : ''}. Troque o que estiver entre colchetes antes de enviar.${r.achada ? ' <button class="link" data-a="ia-forcar">Pedir à IA uma versão para este caso</button>' : ''}</p>` : `<p class="ia-av">Sugestão da IA com as regras da KF. Leia antes de enviar.</p>`}</div>`;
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

// ---------- cliques ----------
document.addEventListener('click', e => {
<<<<<<< HEAD
  const a = e.target.closest('[data-a]')?.dataset.a;
  const mb = e.target.closest('[data-mic]'); if (mb) { e.preventDefault(); ditar(mb); return; }
  if (e.target.closest('#tdes')) { const f = desfazer; desfazer = null; $('toast').classList.remove('on'); f?.(); return; }
  if (a === 'ajustes') { abrirFolha(); return; }
  if (a === 'fechar') { fecharFolha(); return; }
  const tu = e.target.closest('[data-tema-ui]'); if (tu) { P.tema = tu.dataset.temaUi; salvarPrefs(); return; }
  const tx = e.target.closest('[data-texto]'); if (tx) { P.texto = Number(tx.dataset.texto); salvarPrefs(); return; }
  if (e.target.id === 'veu') { if (!$('iaf').hidden) fecharIA(); else fecharFolha(); return; }
  if (a === 'ia') { abrirIA(null); return; }
  if (a === 'ia-fechar') { fecharIA(); return; }
  if (a === 'ia-ir') { perguntarIA(false); return; }
  if (a === 'ia-forcar') { perguntarIA(true); return; }
  if (a === 'ia-semctx') { iaCtx = null; $('iactx').innerHTML = ''; return; }
  if (a === 'ia-copiar') { copiar(e.target.closest('button'), $('iamsg')); return; }
  const ob = e.target.closest('[data-obj]');
  if (ob) { const o = OBJ.find(x => x.id === ob.dataset.obj); if (!o) return; if ($('iaf').hidden) abrirIA(null); $('iaq').value = o.titulo; const d = ob.closest('details.ia-pr'); if (d) d.open = false; mostrarPronta(o, false); return; }
  const abb = e.target.closest('[data-ab]'); if (abb && iaR) { iaSel = Number(abb.dataset.ab); mostrarIA(iaR); return; }
  const pi = e.target.closest('[data-pia]');
  if (pi) { const t = (F?.pendencias?.itens || []).find(x => String(x.id) === pi.dataset.pia); if (t) abrirIA({ n: t.lead?.nome || '', x: [t.texto, t.lead?.etapa, t.atraso > 0 ? `pendente há ${t.atraso} dia${t.atraso > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ') }); return; }
  const vt = e.target.closest('[data-vista]'); if (vt) { vista = vt.dataset.vista; redesenhar(); if (vt.classList.contains('al')) document.getElementById('panorama')?.scrollIntoView({ behavior: 'smooth' }); return; }
  const vc = e.target.closest('[data-vista-c]'); if (vc) { vistaC = vc.dataset.vistaC; redesenhar(); return; }
  const pb = e.target.closest('[data-pv]'); if (pb) { pv = pb.dataset.pv; redesenhar(); return; }
  const vai = e.target.closest('[data-vai]');
  if (vai) { if (souDono() && aba === D.eu.id) vistaC = 'meu'; else vista = 'fazer'; const g = vai.dataset.vai; if (g === 'semana') abertos.add('semana'); redesenhar(); document.getElementById('g-' + g)?.scrollIntoView({ behavior: 'smooth' }); return; }
  const hr = e.target.closest('[data-hero]');
  if (hr && a) {
    const id = Number(hr.dataset.hero);
    if (a === 'copiar-hero') { copiar(e.target.closest('button'), hr.querySelector('.hero-m')); return; }
    if (a === 'feito-hero') { mudar(id, 'feita'); return; }
    if (a === 'abrir-hero') { if (souDono() && aba === D.eu.id) vistaC = 'meu'; else vista = 'fazer'; abertos.add(id); redesenhar(); document.querySelector(`.task[data-id="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  }
=======
  if (cliqueExtra(e)) return;
  const go = e.target.closest('[data-go]');
  if (go) { $('g-' + go.dataset.go)?.scrollIntoView({ behavior: 'smooth' }); return; }
>>>>>>> origin/main
  const tk = e.target.closest('.task');
  if (!tk || !D) return;
  const id = Number(tk.dataset.id), [t, p] = acharV(id);
  if (!t) return;
<<<<<<< HEAD
  if (a === 'copiar') { copiar(e.target.closest('button'), tk.querySelector('.msg')); return; }
  if (a === 'copiar-se') { copiar(e.target.closest('button'), e.target.closest('li').querySelector('[data-txt]')); return; }
  if (a === 'ia-t') { abrirIA({ n: t.n, x: t.x, s: t.s, i: t.i }); return; }
  if (a === 'marcar') { if (podeMarcar(p)) mudar(id, t.estado === 'feita' ? 'aberta' : 'feita'); return; }
=======
  const a = e.target.closest('[data-a]')?.dataset.a;
  if (a === 'copiar') {
    const b = e.target.closest('.copy'), txt = tk.querySelector('.msg').textContent;
    Promise.resolve().then(() => navigator.clipboard.writeText(txt)).then(() => { b.textContent = 'Copiado ✓'; b.classList.add('ok'); setTimeout(() => { b.textContent = 'Copiar'; b.classList.remove('ok'); }, 2500); })
      .catch(() => { const r = document.createRange(); r.selectNodeContents(tk.querySelector('.msg')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = 'Selecionado: copie'; });
    return;
  }
  if (a === 'ia') { const d = t.dados || {}; abrirIA({ n: d.n, x: d.x, s: d.s, i: d.i }); return; }
  if (a === 'marcar') { if (!podeMarcar(p)) return; mudar(t, t.estado === 'feita' ? 'aberta' : 'feita'); return; }
>>>>>>> origin/main
  if (a === 'adiar') { adiando = id; motivo = ''; abertos.add(id); render(); return; }
  if (a === 'cancelar') { adiando = null; motivo = ''; render(); return; }
  if (a === 'hoje') { mudar(id, 'aberta'); return; }
  if (e.target.closest('.adiar')) return;
  if (e.target.closest('.row')) { tk.classList.toggle('open'); if (tk.classList.contains('open')) abertos.add(id); else abertos.delete(id); }
});
document.addEventListener('toggle', e => {
  const d = e.target; if (!d.matches || !d.matches('details[data-det]')) return;
  if (d.open) abertos.add(d.dataset.det); else abertos.delete(d.dataset.det);
}, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('iaf').hidden) fecharIA(); else if (!$('folha').hidden) fecharFolha(); }
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && e.target.id === 'iaq') perguntarIA(false);
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.al[data-vista]')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('input', e => {
  if (e.target.id !== 'mot') return;
  motivo = e.target.value;
  e.target.closest('form').querySelector('[type=submit]').disabled = motivo.trim().length < 3;
});
document.addEventListener('submit', e => {
  const f = e.target.closest('.adiar');
  if (!f) return;
  e.preventDefault();
  const id = Number(f.closest('.task').dataset.id), m = motivo.trim();
  if (m.length < 3) return;
  adiando = null; motivo = '';
  mudar(id, 'adiada', m);
});

<<<<<<< HEAD
aplicarPrefs();
carregar();
=======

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
>>>>>>> origin/main
}
