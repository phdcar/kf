// Plano do dia · Clínica KF
// Desenho do protótipo aprovado (09 e 10/12) com dados reais: plano do dia no Supabase (chave pessoal ?k=...),
// agenda do Faccia e pendências do Kommo pela função kf-tarefas (só leitura), Pergunte à IA pelo servidor.
{
const CFG = window.KF;
// Versão do código. Sobe junto com version.json a cada mudança: a página aberta (inclusive o app da Tela de Início)
// percebe a versão nova e se atualiza sozinha, sem ninguém precisar recarregar.
const VERSAO = 181;
const TZ = 'America/Bahia';
const $ = id => document.getElementById(id);
// a página rola dentro do body, não na janela (v43): assim o Safari do iOS 26 não encolhe a barra de endereço
// com a rolagem e a barra das abas fica parada no pé da tela
const rolY = () => document.body.scrollTop;
const rolar = y => { document.body.scrollTop = y; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MIC = id => `<button type="button" class="mic" data-mic="${id}" aria-label="Falar em vez de digitar"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg></button>`;
const MOTIVOS = ['Pediu um tempo', 'Aguarda a paciente', 'Sem resposta', 'Sem horário livre'];
// motivos da Deise (pacientes da casa): retorno, recorrência, rechamada e resgate
// mandar paciente entre Renata e Deise (Carlos, 10/12): motivos rápidos conforme o destino
const MOTIVOS_MANDAR = {
  deise: ['Já é paciente da casa', 'É retorno ou recorrência', 'Quer remarcar no Faccia', 'Assunto de saldo ou pagamento'],
  renata: ['É lead novo', 'Ainda não veio à clínica', 'Quer marcar a primeira consulta', 'É recorrência ou retorno', 'Pede orçamento ou procedimento novo'],
  isis: ['É lead novo', 'Ainda não veio à clínica', 'Quer marcar a primeira consulta', 'É recorrência ou retorno', 'Pede orçamento ou procedimento novo'],
};
// Leads (Carlos, 15/12): a Isis tem a mesma posição da Renata no atendimento, então recebe as mesmas listas e quadros.
const LEADS = ['renata', 'isis'];
const PAPEL_EQUIPE = { renata: 'A Renata cuida dos leads (quem ainda não veio à clínica).', isis: 'A Isis cuida dos leads (quem ainda não veio à clínica), como a Renata.', deise: 'A Deise cuida dos pacientes da casa: retorno, recorrência, rechamada e resgate.' };
const MOTIVOS_CASA = ['Pediu um tempo', 'Sem resposta', 'Sem horário na agenda', 'Ainda não é a hora', 'Aguarda a Dra. Kamila'];
const PEDIU_TEMPO = /(pediu|preciso|precisa|quer) (de )?(um )?tempo|vou pensar|vai pensar|entr[ao] em contato|te (aviso|chamo|retorno)|mais (pra|para) frente|o mais breve/i;
const VOLTAS = [[1, 'Amanhã'], [2, 'Em 2 dias'], [7, 'Em 1 semana']];
const diaVolta = (base, n) => { const d = new Date(base + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const rotVolta = (v, base) => { if (!v) return 'amanhã'; const n = difDias(v, base); return n <= 1 ? 'amanhã' : `${diaSemana(v)}, ${dataCurta(v)}`; };
const VIVAS = ['Feito. Uma a menos na cabeça.', 'Pronto. {n} está em dia.', 'Isso. Ninguém ficou esperando.', 'Boa. Próxima.', 'Feito com carinho 🌷'];

// ---------- chave pessoal ----------
let chave = new URLSearchParams(location.search).get('k') || '';
try {
  if (chave) localStorage.setItem('kf-plano-chave', chave);
  else chave = localStorage.getItem('kf-plano-chave') || '';
} catch (e) {}
// Tela de Início (iPhone): o app instalado não enxerga o que o Safari guardou. O manifest.webmanifest não tem start_url,
// então o iPhone instala o endereço aberto na hora, que leva o link pessoal (?k=...). Nada de manifest montado em
// data: (o Safari do iPhone não instalava com ele).
if (chave) try {
  const qs = new URLSearchParams(location.search);
  if (!qs.get('k') || qs.has('r')) history.replaceState(null, '', `${location.pathname}?k=${encodeURIComponent(chave)}${location.hash}`);
} catch (e) {}

// ---------- preferências do aparelho (aparência e tamanho do texto) ----------
const PK = 'kf-plano-prefs';
let P = { tema: 'auto', texto: 1, estilo: 'classico' };
try { Object.assign(P, JSON.parse(localStorage.getItem(PK)) || {}); } catch (e) {}
const escuro = () => P.tema === 'dark' || (P.tema === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
function aplicarPrefs() {
  const r = document.documentElement;
  if (P.tema === 'auto') delete r.dataset.aparencia; else r.dataset.aparencia = P.tema;
  r.style.setProperty('--z', P.texto);
  r.dataset.estilo = P.estilo === 'relevo' ? 'relevo' : 'classico';
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = escuro() ? '#0d0d0f' : '#f4f4f2';
  for (const b of document.querySelectorAll('[data-tema-ui]')) b.setAttribute('aria-checked', b.dataset.temaUi === P.tema);
  for (const b of document.querySelectorAll('[data-texto]')) b.setAttribute('aria-checked', Number(b.dataset.texto) === P.texto);
  for (const b of document.querySelectorAll('[data-estilo-ui]')) b.setAttribute('aria-checked', b.dataset.estiloUi === P.estilo);
}
const salvarPrefs = () => { try { localStorage.setItem(PK, JSON.stringify(P)); } catch (e) {} aplicarPrefs(); };
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', aplicarPrefs);

// ---------- estado ----------
let D = null;            // resposta de tarefas_abrir
let F = null, fontesEm = 0;  // agenda do Faccia e pendências do Kommo
let aba = null, vista = 'fazer', vistaC = 'hoje', pv = 'atr';
const abertos = new Set();
let adiando = null, motivo = '', voltaEm = 1, dataVolta = null, modoAdiar = 'adiar', notaAdiar = '', pendAdiar = true, sugAdiar = '';
// mudar o que o sistema sugeriu (Carlos, 10/12): prioridade ou mensagem, sempre com o porquê
let mudando = null, mudCampo = 'nivel', mudValor = '', mudPorque = '', mudPedir = false;
let desfazendo = null, desPorque = '';
let mandando = null, mandPara = null, mandPorque = '';
let vendoAj = null;  // gaveta com a sugestão original e o porquê de cada mudança
const MOTIVOS_DES = ['Marquei por engano', 'Ainda não fiz', 'Não respondeu'];
let ocupado = 0, ultimaCarga = 0;

// texto escrito pela equipe (porquê, motivo, nota, mensagem) sai com a primeira letra maiúscula e sem espaços sobrando
const caprichar = x => { const s = String(x).replace(/[ \t]+/g, ' ').replace(/ +([,.;:!?])/g, '$1').trim(); return s ? s[0].toLocaleUpperCase('pt-BR') + s.slice(1) : s; };
async function rpc(fn, body) {
  if (body) for (const k of ['p_porque', 'p_motivo', 'p_nota']) if (typeof body[k] === 'string') body[k] = caprichar(body[k]);
  if (body && body.p_campo === 'm' && typeof body.p_valor === 'string') body.p_valor = caprichar(body.p_valor);
  const r = await fetch(`${CFG.url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: CFG.key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    const e = new Error((j && j.message) || 'erro');
    e.negado = j && j.code === '28000'; e.code = j && j.code;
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
const dia = iso => new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ });
const hora = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: TZ }); };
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
  { id: 'recebidas', l: 'Recebidas', c: 'lil', d: 'Transferidas para você hoje, com quem transferiu e o porquê.', f: t => !t.atraso && t.rec },
  { id: 'agora', l: 'Agora', c: 'red', d: 'Não pode esperar.', f: t => !t.atraso && !t.rec && t.nivel === 'agora' },
  { id: 'hoje', l: 'Ainda hoje', c: 'amb', d: 'Antes de encerrar o dia.', f: t => !t.atraso && !t.rec && t.nivel === 'hoje' },
  { id: 'semana', l: 'Pode esperar', c: 'grn', d: 'Para esta semana, quando sobrar tempo.', f: t => !t.atraso && !t.rec && t.nivel === 'semana' },
];
const grupoId = id => GRUPOS.find(g => g.id === id);
const pessoa = id => D.pessoas.find(p => p.id === id);
// equipe sem plano gravado para o dia mostrado (ex.: Isis antes de o Claude gravar o plano de hoje)
// papel da pessoa: o dono (Carlos) ou a equipe. Um lugar só, para mudar a regra sem caçar as telas.
const ehDono = p => p.papel === 'dono';
const ehEquipe = p => p.papel === 'equipe';
const semPlano = p => ehEquipe(p) && !p.plano;
const souDono = () => ehDono(D.eu);
const podeMarcar = p => p.id === D.eu.id;
// nome de pessoa com a inicial maiúscula em cada palavra, menos de, da, do, das, dos, e (Carlos, 10/12)
// REGRA DA CASA (Carlos, 10/12): todo nome de pessoa com a primeira letra de cada palavra maiúscula e o resto minúsculo;
// de, da, do, das, dos, e sempre minúsculos. A mesma regra está no servidor (kf-tarefas) e no banco (tarefas.nome_bonito).
const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
// cartão de paciente do plano: marcado com pac, ligado a um lead ou no formato "Nome S."
const NOME_INICIAL = /^[\p{L}'’-]+( [\p{L}'’-]+)* \p{L}\.$/u;
const ehNome = d => !!(d && d.n && (d.pac || d.lead || NOME_INICIAL.test(String(d.n).trim())));
// nome curto para o aviso do topo: primeiro e último nome (28/12)
const nomeCurto = n => { const p = nomeBonito(n).split(' ').filter(Boolean); return p.length > 2 ? `${p[0]} ${p[p.length - 1]}` : p.join(' '); };
// nas caixas pequenas de Hoje o nome de pessoa também fica curto, para caber na linha com a hora; tarefa sem paciente fica inteira
const nomeCaixa = (n, gente = true) => gente && n && !/ e |\(/.test(n) ? nomeCurto(n) : n;
function nomeBonito(n) {
  const s = String(n || '').trim().replace(/\s+/g, ' ');
  if (!s) return s;
  return s.split(' ').map((w, i) => {
    const lw = w.toLocaleLowerCase('pt-BR');
    if (i > 0 && PARTICULAS.has(lw)) return lw;
    return lw.replace(/(^|[-'’])(\p{L})/gu, (_, c, l) => c + l.toLocaleUpperCase('pt-BR'));
  }).join(' ');
}
function vis(t, p) {
  const d0 = t.dados || {}, d = t.lead || ehNome(d0) ? { ...d0, n: nomeBonito(d0.n) } : d0;
  const g = (p.plano?.grupos || []).find(x => x.id === t.grupo) || {};
  const atraso = t.atrasada_de && !d.combinado ? Math.max(1, difDias(D.data, t.atrasada_de)) : 0;
  const nivelSug = d.nivel || NIVEL_COR[g.c] || 'hoje';
  const aj = t.ajustes || [], ult = c => [...aj].reverse().find(a => a.campo === c);
  const an = ult('nivel'), am = ult('m');
  // mandada por outra pessoa da equipe (Carlos, 10/12): a última troca de lista que trouxe para cá
  const veio = [...aj].reverse().find(a => a.campo === 'pessoa');
  const recebida = veio && veio.para === p.id ? veio : null;
  const v = { ...d, id: t.id, raw: t, estado: t.estado, atraso, obrig: t.obrigatoria, nivel: an ? an.para : nivelSug, m: am ? am.para : d.m, nivelSug, mSug: d.m, aj, tema: g.l || d.tema || '', recebida, rec: !!recebida && t.grupo === 'recebidas' };
  v.ct = CASA.includes(p.id) ? tipoCasa(v) : null;
  return v;
}
const lista = p => p.tarefas.map(t => vis(t, p));
const aberta = t => t.estado === 'aberta';
// Ordem fixa (Carlos, 10/12): urgente (confirmações) > respostas às pacientes > o resto, mantendo a ordem do plano.
// Deise (Carlos, 10/12: "Renata lida com leads, Deise com pacientes da casa"): confirmações > comece > retorno >
// recorrência > rechamada > resgate > o resto. A Renata segue: confirmações > comece > respostas > o resto.
const RESP = ['comece', 'responder', 'primeira'];
const rank = t => /confirm/i.test(`${t.raw.grupo} ${t.raw.k} ${t.x || ''}`) ? 0 : t.raw.grupo === 'comece' ? 1 : t.ct ? TIPO_CASA[t.ct][3] : RESP.includes(t.raw.grupo) ? 2 : 6;
// Chance de agendar (leads da Renata, aprovada em 10/12) ou chance de voltar (pacientes da Deise): nota maior sobe na mesma faixa.
const notaDe = t => notaLead(t) || notaCasa(t);
const porNota = (a, b) => (notaDe(b)?.total ?? -1) - (notaDe(a)?.total ?? -1);
const doGrupo = (ts, g) => ts.filter(t => !t.obrig && g.f(t)).map((t, i) => [t, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || porNota(a[0], b[0]) || a[1] - b[1]).map(x => x[0]);
const faltam = p => lista(p).filter(t => (t.obrig || t.nivel !== 'semana') && aberta(t));
const atrasadas = p => lista(p).filter(t => t.atraso && aberta(t));
const acharV = id => { for (const p of D.pessoas) { const t = p.tarefas.find(x => x.id === id); if (t) return [vis(t, p), p]; } return []; };


// ---------- chance de agendar (Carlos, 10/12) ----------
// dados.nota vem da leitura da conversa na hora de montar o plano:
// { origem: 'bio'|'patrocinado'|'indicacao'|'', interesse: 0-40, interesse_porque, ultima: ISO da última mensagem dela,
//   bairro, casa: true se o bairro é 🏠 (mesma lista da Abertura do Dia), fora: mora fora de Salvador, adiou: empurrou para outro mês,
//   freio: 'Perfil errado' | 'Convênio' ... (vai para o fim da fila) }
// Pesos: origem até 20 · interesse até 40 · resposta até 25 · 🏠 bairro 15 · freios −15 (adiou) e −10 (fora). Máximo 100.
const ORIGEM = { bio: ['Veio pela bio', 15, 'lil'], patrocinado: ['Veio do patrocinado', 8, 'amb'], indicacao: ['Veio por indicação', 20, 'grn'] };
function notaLead(t) {
  const n = t.nota;
  if (!n || typeof n !== 'object') return null;
  const partes = [];
  const o = ORIGEM[n.origem] || ['Origem não marcada', 8, 'brn'];
  partes.push([n.origem === 'bio' ? 'bio' : n.origem === 'patrocinado' ? 'patrocinado' : n.origem === 'indicacao' ? 'indicação' : 'sem origem', o[1]]);
  const int = Math.max(0, Math.min(40, Number(n.interesse) || 0));
  partes.push([n.interesse_porque || (int ? 'interesse' : 'sem sinal de interesse'), int]);
  let resp = 0, rt = 'nunca respondeu';
  if (n.ultima) {
    const h = (Date.now() - Date.parse(n.ultima)) / 36e5;
    if (h >= 0 && h <= 24) { resp = 25; rt = 'respondeu nas últimas 24h'; }
    else if (h <= 48) { resp = 15; rt = 'respondeu há 1 a 2 dias'; }
    else if (h > 48) { resp = 5; rt = 'sem resposta há mais de 2 dias'; }
  }
  partes.push([rt, resp]);
  if (n.casa && n.bairro) partes.push([`🏠 ${n.bairro}`, 15]);
  if (n.adiou) partes.push(['adiou para outro mês', -15]);
  if (n.fora) partes.push(['mora fora de Salvador', -10]);
  let total = Math.max(0, Math.min(100, partes.reduce((a, [, v]) => a + v, 0)));
  if (n.freio) { total = 0; partes.push([String(n.freio), 0]); }
  return { total, partes, origem: o, faixa: total >= 65 ? 'grn' : total >= 40 ? 'amb' : 'brn' };
}

// ---------- pacientes da casa (Deise, Carlos 10/12): retorno, recorrência, rechamada e resgate ----------
// A Deise não recebe a fila de leads. Na lista dela entram pacientes que já vieram à clínica; o Faccia tem o histórico.
// dados.casa vem do Faccia na hora de montar o plano (nada disso fica no repositório):
// { tipo: 'retorno'|'recorrencia'|'rechamada'|'resgate', procedimento, ultima: 'AAAA-MM-DD' (última visita), visitas,
//   intervalo: dias entre visitas para esse procedimento, saldo: tem saldo ou pacote para usar, orcamento: aprovado e não feito,
//   respondeu: ISO da última mensagem dela, bairro, casa_bairro: bairro 🏠, freio: 'Mudou de cidade' ... (vai para o fim) }
// Chance de voltar (proposta, até 100): momento até 35 · vínculo (visitas) até 20 · saldo 20 ou orçamento 15 · resposta até 15 · 🏠 10.
const CASA = ['deise'];
// tipo: [rótulo, cor, intervalo padrão em dias, ordem na fila]
const TIPO_CASA = { retorno: ['Retorno', 'lil', 30, 2], recorrencia: ['Recorrência', 'grn', 120, 3], rechamada: ['Rechamada', 'amb', 90, 4], resgate: ['Resgate', 'brn', 180, 5] };
const normTxt = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function tipoCasa(t) {
  const k = normTxt(t.casa?.tipo);
  if (TIPO_CASA[k]) return k;
  const g = t.raw?.grupo;
  if (g === 'acompanhar') return 'retorno';
  if (g === 'reativar') return 'resgate';
  const s = normTxt(`${t.x || ''} ${t.tema || ''} ${t.raw?.k || ''}`);
  if (/recorr/.test(s)) return 'recorrencia';
  if (/recham/.test(s)) return 'rechamada';
  if (/resgat|reativ/.test(s)) return 'resgate';
  if (/retorno/.test(s)) return 'retorno';
  return null;
}
const haQuanto = d => d >= 60 ? `${Math.round(d / 30)} meses` : d === 1 ? '1 dia' : `${d} dias`;
function notaCasa(t) {
  const c = t.casa;
  if (!c || typeof c !== 'object' || !D) return null;
  const tp = TIPO_CASA[t.ct] || null, partes = [];
  const iv = Number(c.intervalo) || (tp ? tp[2] : 0);
  let mom = 0, mt = 'sem data da última visita';
  if (c.ultima) {
    const d = Math.max(0, difDias(D.hoje, String(c.ultima).slice(0, 10))), r = iv ? d / iv : 0, q = haQuanto(d);
    if (!iv) { mom = 10; mt = `última visita há ${q}`; }
    else if (r < 0.75) { mom = 5; mt = `ainda cedo (${q} de ${iv} dias)`; }
    else if (r < 0.9) { mom = 20; mt = `chegando a hora (${q})`; }
    else if (r <= 1.3) { mom = 35; mt = `na hora certa (${q})`; }
    else if (r <= 2) { mom = 25; mt = `passou da hora (${q})`; }
    else { mom = 10; mt = `sem vir há ${q}`; }
  }
  partes.push([mt, mom]);
  const v = Number(c.visitas) || 0;
  if (v) partes.push([`${v} visita${v > 1 ? 's' : ''}`, v >= 5 ? 20 : v >= 3 ? 15 : v === 2 ? 10 : 5]);
  if (c.saldo) partes.push(['tem saldo para usar', 20]);
  else if (c.orcamento) partes.push(['orçamento aprovado', 15]);
  if (c.respondeu) {
    const h = (Date.now() - Date.parse(c.respondeu)) / 36e5;
    if (h >= 0 && h <= 24) partes.push(['respondeu nas últimas 24h', 15]);
    else if (h <= 48) partes.push(['respondeu há 1 a 2 dias', 10]);
    else if (h > 48) partes.push(['sem resposta há mais de 2 dias', 3]);
  }
  if (c.casa_bairro && c.bairro) partes.push([`🏠 ${c.bairro}`, 10]);
  let total = Math.max(0, Math.min(100, partes.reduce((a, [, x]) => a + x, 0)));
  if (c.freio) { total = 0; partes.push([String(c.freio), 0]); }
  return { total, partes, rot: 'Chance de voltar', faixa: total >= 65 ? 'grn' : total >= 40 ? 'amb' : 'brn' };
}
// linha curta do Faccia no cartão: última visita, quantas vezes veio, procedimento, saldo ou orçamento
function linhaCasa(t) {
  const c = t.casa; if (!c || typeof c !== 'object') return '';
  const p = [];
  if (c.ultima && D) { const u = String(c.ultima).slice(0, 10); p.push(`Última visita ${dataCurta(u)}/${u.slice(2, 4)} (há ${haQuanto(Math.max(0, difDias(D.hoje, u)))})`); }
  if (c.visitas) p.push(`${c.visitas} visita${c.visitas > 1 ? 's' : ''}`);
  if (c.procedimento) p.push(String(c.procedimento));
  if (c.saldo) p.push('tem saldo');
  else if (c.orcamento) p.push('orçamento aprovado');
  return p.length ? `<p class="casa-i">Faccia: ${esc(p.join(' · '))}</p>` : '';
}
// agenda do Faccia (só leitura) de um dia, para a Deise ver antes de sugerir horário
const agMax = () => F?.agenda ? diaVolta(F.agenda.hoje, 7) : null;
function agendaDia(dia) {
  if (!F?.agenda) return `<p class="ag-dia">${esc(F?.agendaErro || 'Lendo a agenda do Faccia…')}</p>`;
  if (dia > agMax()) return `<p class="ag-dia">A agenda do Faccia aparece aqui só até ${esc(diaSemana(agMax()))}, ${esc(dataCurta(agMax()))}. Para ${esc(dataCurta(dia))}, confira no Faccia.</p>`;
  const it = F.agenda.itens.filter(a => a.dia === dia);
  if (!it.length) return `<p class="ag-dia">Faccia, ${esc(diaSemana(dia))} ${esc(dataCurta(dia))}: nada marcado ainda.</p>`;
  return `<div class="ag-dia"><p>Faccia, ${esc(diaSemana(dia))} ${esc(dataCurta(dia))}: ${it.length} marcado${it.length > 1 ? 's' : ''} (só leitura)</p><ul>${it.map(a => `<li><time>${esc(a.h)}${a.fim ? '–' + esc(a.fim) : ''}</time> ${esc(a.p === 'Reserva' ? 'Reserva' : a.tipo)}</li>`).join('')}</ul></div>`;
}
// Horários possíveis (29/12): a API do Faccia não mostra expediente nem bloqueio, então é "possível", nunca "livre".
// Só aparece quando faz sentido oferecer: a pessoa está na espera com a janela de 24 h aberta, sem consulta futura no Faccia.
// Sem expediente no servidor, nada aparece. KF_TESTE.horarios só para conferir as telas.
function horariosBloco(n, esp) {
  const h = (window.KF_TESTE && window.KF_TESTE.horarios) || F?.horarios;
  if (!h || h.estado === 'sem-config') return '';
  if (gch?.r?.pode_horario !== true) return '';  // só depois da resposta da IA, com assunto consulta e quer agendar sim
  if (esp?.situacao?.janela?.aberta !== true) return '';  // sem janela aberta ou fora da espera: não oferece
  const hoje = F?.agenda?.hoje;
  if (F?.agenda && (F.agenda.itens || []).some(a => a.p && mesmoNome(a.p, n) && a.dia >= hoje && a.st !== 'faltou')) return '';  // já tem consulta futura
  const corpo = h.estado === 'incompleta' ? '<p class="hor-x">Não consegui ler a agenda do Faccia inteira agora. Confira no Faccia antes de oferecer.</p>'
    : h.estado === 'nenhum' ? '<p class="hor-x">Nenhum horário possível nos próximos dias. Confira no Faccia.</p>'
    : `<ul class="hor-l">${(h.itens || []).slice(0, 3).map(x => `<li>${esc(diaSemana(x.dia))} ${esc(dataCurta(x.dia))} às ${esc(x.h)}</li>`).join('')}</ul><p class="hor-x">Confirme no Faccia antes de oferecer.</p>`;
  return `<div class="hor" role="region" aria-label="Horários possíveis"><h3>Horários possíveis</h3>${corpo}</div>`;
}
// no histórico: o que o Faccia mostra dela (próximos 7 dias) e os dados da casa vindos do plano
const tokens = n => normTxt(String(n || '').replace(/\s*\(.*?\)\s*/g, ' ')).split(/\s+/).filter(x => x.length > 1 && !['da', 'de', 'do', 'das', 'dos'].includes(x));
const mesmoNome = (a, b) => { const x = tokens(a), y = tokens(b); if (!x.length || !y.length) return false; const [m, M] = x.length <= y.length ? [x, y] : [y, x]; return m.every(w => M.includes(w)); };
function facciaDe(n) {
  if (!ehPaciente(n)) return '';
  let h = '';
  if (F?.agenda) {
    const ag = F.agenda.itens.filter(a => a.p && mesmoNome(a.p, n));
    h += ag.length ? `<p class="hist-fac"><b>No Faccia:</b> ${ag.slice(0, 3).map(a => `${esc(a.dia === F.agenda.hoje ? 'hoje' : diaSemana(a.dia) + ' ' + dataCurta(a.dia))} às ${esc(a.h)}, ${esc(a.tipo)}${a.st ? ` (${esc(a.st)})` : ''}`).join(' · ')}</p>` : `<p class="hist-fac"><b>No Faccia:</b> nada marcado até ${esc(dataCurta(agMax()))}.</p>`;
  }
  for (const p of D?.pessoas || []) for (const t of p.tarefas) if (t.dados?.casa && mesmoNome(t.dados.n, n)) { const l = linhaCasa({ casa: t.dados.casa }); if (l) return h + l; }
  return h;
}
// objeção que a pessoa falou: a do plano (dados.obj) ou a que aparece no que foi dito; textos só da base aprovada (objecoes.js)
function objecaoDe(t) {
  const lista = window.OBJECOES || [];
  if (t.obj) return lista.find(o => o.id === t.obj) || null;
  if (!t.s) return null;
  const q = String(t.s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let melhor = null, tam = 0;
  for (const o of lista) for (const f of o.falas) { const k = f.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); if (q.includes(k) && k.length > tam) { melhor = o; tam = k.length; } }
  return melhor;
}
// tons da base aprovada, do mais suave ao mais incisivo: Acolher > Valor > Firme (Saída honrosa por último)
const TOM_OBJ = { Acolher: [0, 'Suave'], Valor: [1, 'Mais amena'], Firme: [2, 'Mais incisiva'], 'Saída honrosa': [3, 'Saída honrosa'] };
function listaObj(abs, rec, nome) {
  return abs.map((a, i) => ({ ...a, i })).sort((a, b) => (TOM_OBJ[a.nome]?.[0] ?? a.i) - (TOM_OBJ[b.nome]?.[0] ?? b.i))
    .map(a => `<li${a.i === rec ? ' class="rec"' : ''}><b>${esc(TOM_OBJ[a.nome] && TOM_OBJ[a.nome][1] !== a.nome ? `${TOM_OBJ[a.nome][1]} (${a.nome.toLowerCase()})` : a.nome)}${a.i === rec ? ' · recomendada' : ''}</b><br><span data-txt>${esc(String(a.mensagem).replace(/\[Nome\]/g, nome))}</span> <button class="mini" data-a="copiar-se">Copiar</button></li>`).join('');
}
// saída de objeção escrita pela IA para esta paciente (23/12), guardada no aparelho até o fim do dia; sem dado da paciente além do nome
const OBJK = 'kf-objecoes';
const chaveObj = (n, id) => chaveG(n) + '|' + id;
function objecaoGuardada(k) { try { const g = JSON.parse(localStorage.getItem(OBJK)) || {}; return g.data === D?.data && g.v === VERSAO ? (g.itens || {})[k] || null : null; } catch (e) { return null; } }
function guardarObjecao(k, r) { try { const g = JSON.parse(localStorage.getItem(OBJK)) || {}; const it = g.data === D?.data && g.v === VERSAO ? (g.itens || {}) : {}; it[k] = r; localStorage.setItem(OBJK, JSON.stringify({ data: D.data, v: VERSAO, itens: it })); } catch (e) {} }
// o que vai para a IA sobre a objeção: conduta e fatos aprovados, sem as frases prontas da base (23/12)
// (proxima_duvida e convite entram quando a base tiver: a IA os usa como gancho, sem mudar a conduta)
// a IA recebe a conduta sem trechos de relato (conduta_ia) e sem rótulos de prova social: nada de material que a base não traz
const resumoObj = o => ({ id: o.id, titulo: o.titulo, conduta: o.conduta_ia || o.conduta, abordagens: o.abordagens.map(a => ({ nome: a.nome, base: /prova social/i.test(a.base) ? 'Escolha informada' : a.base })), nao_diga: o.nao_diga, fato_obrigatorio: o.fato_obrigatorio, proxima_duvida: o.proxima_duvida, convite: o.convite });
const soCaminho = (o, dono) => !!o.arvore && (!!o.so_consulta || dono === 'renata' || dono === 'isis');
// de quem é a conversa no Pergunte à IA: o dono da paciente aberta ou, sem paciente, a lista que está na tela
const donoIA = () => { const t = iaCtx?.n ? tarefaDe(iaCtx.n)?.t : null; return (t && acharV(t.id)[1]?.id) || aba; };
let objCarr = null, objErro = null;
function blocoObjecao(t) {
  const o = objecaoDe(t);
  if (!o) return '';
  // cada fala tem uma resposta só, a do Caminho até a consulta (Carlos, 23/12). Na lista da Deise, "vou pensar",
  // "achei caro" e parecidas costumam ser sobre o tratamento: fica o texto padrão, com o caminho a um toque.
  const caminho = o.arvore ? `<button type="button" class="arv-ob" data-arv-no="${o.arvore}" data-arv-n="${esc(t.n || '')}">${ICONE_ARVORE}<span>${soCaminho(o, acharV(t.id)[1]?.id) ? 'Ver a resposta no caminho' : 'Abrir no Caminho até a consulta'}</span></button>` : '';
  if (soCaminho(o, acharV(t.id)[1]?.id)) return `<div class="obj"><p class="obj-t">Objeção: <b>${esc(o.titulo)}</b></p>${caminho}</div>`;
  const nome = String(t.n || '').trim().split(/\s+/)[0] || '[Nome]';
  const k = chaveObj(t.n, o.id);
  const pers = null;  // 27/12: a IA só escreve com o texto que a pessoa mandou; o card não o tem
  const erro = objErro && objErro.k === k ? objErro.m : '';
  const ab = pers ? listaObj(pers.abordagens, pers.recomendada || 0, nome) : listaObj(o.abordagens, o.recomendada || 0, nome);
  const botao = '';  // 27/12: sem IA nesta tela; a resposta com a mensagem da pessoa fica na ficha
  const cabeca = pers ? 'Escrita agora pela IA, com a conduta da KF' : 'Texto padrão da KF';
  return `<div class="obj"><p class="obj-t">Objeção: <b>${esc(o.titulo)}</b></p><p class="obj-c">${esc(o.conduta)}</p><p class="obj-s">${cabeca} · ${botao}${erro ? `<br><span class="warn">${esc(erro)}</span>` : ''}</p><ul class="if">${ab}</ul>${o.nao_diga ? `<p class="warn">Não diga: ${esc(Array.isArray(o.nao_diga) ? o.nao_diga.join(' · ') : o.nao_diga)}</p>` : ''}${caminho}</div>`;
}
// gera as saídas para esta paciente quando a equipe pede (não para a lista toda); o texto padrão segue na tela se falhar
async function gerarObjecao(t) {
  return;  // 27/12: sem o texto da pessoa a IA não escreve objeção
  const o = objecaoDe(t); if (!o) return;
  const k = chaveObj(t.n, o.id);
  objCarr = k; objErro = null; render();
  try {
    const out = await funcao({ acao: 'objecao', objecao: resumoObj(o), contexto: { n: t.n, x: t.x || '', s: t.s || '', i: t.i || '', falado: t.falado || '' }, evitar: angulosUsados() });
    if (out.erro) objErro = { k, m: out.erro };
    else if (out.r?.abordagens?.length) guardarObjecao(k, { abordagens: out.r.abordagens, recomendada: out.r.recomendada || 0, em: Date.now() });
    else objErro = { k, m: 'A IA não trouxe saídas. Use o texto padrão.' };
  } catch (e) { objErro = { k, m: erroIA(e, 'Não consegui agora.') }; }
  objCarr = null; render();
}
function blocoNota(t) {
  const r = notaDe(t);
  if (!r) return '';
  return `<div class="nota-l"><span class="tag c-${r.faixa}">${r.rot || 'Chance de agendar'} ${r.total}</span><span class="nota-p">${r.partes.map(([l, v]) => `${esc(l)} <b>${v > 0 ? '+' : ''}${v}</b>`).join(' · ')}</span></div>`;
}

// ---------- tocar no nome abre a conversa no Kommo (Carlos, 10/12) ----------
const KOMMO_URL = 'https://kfclnc979.kommo.com';
const KOMMO_POR = 'Kommo';  // marcado_por das tarefas que o servidor marcou sozinho (feito sozinho, v41)
const NAO_PACIENTE = /^(Ninguém|Qualificação|Mover|Saldos|Orçamentos|Contato sem nome|Kommo|Reserva|—)/i;
const ehPaciente = n => n && !NAO_PACIENTE.test(n) && !/ e /.test(n);
// tocar no nome abre o histórico da paciente (item 4, 10/12); de lá, um toque abre o Kommo
const nomeK = (n, lead) => lead || ehPaciente(n) ? `<button type="button" class="nk" data-hist="${esc(lead || '')}" data-hn="${esc(n)}" aria-label="Histórico de ${esc(n)}">${esc(n)}</button>` : esc(n);
const kommoCache = new Map();
const nomeKommo = nome => nome.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+\p{L}\.$/u, '').trim();
// só com o nome: o lead é procurado enquanto a pessoa segura. Ao soltar, abre o lead achado ou, se ainda não veio, a busca do Kommo
const urlKommo = nome => kommoCache.get(nomeKommo(nome)) || `${KOMMO_URL}/leads/list/?term=${encodeURIComponent(nomeKommo(nome))}`;
const kommoPend = new Set();
function procurarKommo(nome) {
  const q = nomeKommo(nome); if (kommoCache.has(q) || kommoPend.has(q)) return;
  kommoPend.add(q);
  funcao({ acao: 'kommo', q }).then(j => { if (j?.url) kommoCache.set(q, j.url); }).catch(() => {}).finally(() => kommoPend.delete(q));
}
// "Abrir no Kommo" (25/12, Carlos escolheu): um toque. É um link de verdade, em aba nova; o endereço já sai pronto no desenho
const hrefKommo = (lead, nome) => {
  if (lead) return `${KOMMO_URL}/leads/detail/${encodeURIComponent(lead)}`;
  procurarKommo(nome); return urlKommo(nome);
};

// ---------- histórico por paciente (item 4): o que foi feito, adiado, desfeito e mudado, por quem e por quê ----------
let histCtl = 0, histAtual = null;
// ---------- transferir de qualquer ficha (Carlos, 23/12): com quem está hoje, para quem vai, motivo de um toque ----------
// Vale também sem tarefa no plano do dia (Esperando, pendências do Kommo). Com tarefa hoje, ela vai junto. A gaveta fica
// só para a tarefa sem número de lead.
let pacAberto = false;
// a flor da responsável (Carlos, 23/12): cada uma tem cor e número de pétalas próprios, para reconhecer de relance;
// a inicial e o nome dizem o mesmo por escrito. Cores longe das de alerta (vermelho, amarelo) e do lilás da IA.
const PETALAS = { renata: 8, deise: 5, isis: 6 };
const contorno = petalas => {
  const pt = [];
  for (let i = 0; i < 240; i++) { const g = i / 240 * 2 * Math.PI, d = 18.5 + 5 * Math.sqrt(Math.abs(Math.cos(petalas * g / 2))); pt.push(`${(24 + d * Math.sin(g)).toFixed(1)} ${(24 - d * Math.cos(g)).toFixed(1)}`); }
  return `M${pt.join('L')}Z`;
};
const FLOR = Object.fromEntries(Object.entries(PETALAS).map(([p, n]) => [p, contorno(n)]));
const flor = p => `<svg class="flor" viewBox="0 0 48 48" aria-hidden="true"><path d="${FLOR[p] || contorno(12)}"/>${FLOR[p] ? `<text x="24" y="24" dy=".355em">${esc((QUEM[p] || p)[0])}</text>` : '<circle cx="24" cy="24" r="3"/>'}</svg>`;
let florVista = '';
const chaveNome = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
function itemDaFicha(lead, n) {
  if (!F) return null;
  const todos = [...(F.sinais?.aguardando || []), ...(F.sinais?.semRetorno || []), ...(F.pendencias?.itens || []).filter(t => t.lead).map(t => ({ ...t, id: t.lead.id, nome: t.lead.nome }))];
  const k = chaveNome(n);
  return todos.find(x => lead ? String(x.id) === String(lead) : chaveNome(x.nome) === k) || null;
}
function renderHistT() {
  const el = $('histT'); if (!el || !histAtual || !D || (el.querySelector('.segurando') && adiaRedesenho())) return;
  const { lead, n } = histAtual;
  const tt = tarefaDeHoje(lead, n), it = tt ? null : itemDaFicha(lead, n);
  const dono = tt ? tt[1].id : (it?.dono || null);
  const troca = tt ? (tt[0].recebida ? { de: tt[0].recebida.de, quem: tt[0].recebida.quem, porque: tt[0].recebida.porque } : null) : (it?.transferida || null);
  const pode = ehDono(D.eu) || ehEquipe(D.eu);
  // a troca feita direto no Kommo também aparece, sem nome: o Kommo não diz qual colega mudou
  const quem = !troca ? '' : troca.quem === 'Kommo' ? `<small>${troca.de ? `Veio da ${esc(QUEM[troca.de] || troca.de)}, t` : 'T'}rocada no Kommo</small>` : `<small>${troca.de ? `Veio da ${esc(QUEM[troca.de] || troca.de)}, ` : ''}transferida por ${esc(troca.quem)}${troca.porque && troca.porque !== 'Transferida pela equipe' ? `: ${esc(troca.porque)}` : ''}</small>`;
  const gaveta = tt && !lead;
  // setinhas discretas ao lado do nome da dona; o pop-up com as três nomes abre logo acima
  const seta = pode && !gaveta ? `<div class="pac-wrap"><button type="button" class="pac-t" data-a="pac-abrir" aria-expanded="${pacAberto}" aria-label="Transferir para outra colega">${TROCA}</button>${pacAberto ? `<div class="pac-pop" role="group" aria-label="Transferir para"><p>Transferir para</p>${EQUIPE.map(x => `<button type="button" class="pac-n${x === dono ? ' atual' : ''}" data-resp="${x}" data-seg="pac" data-para="${x}"${x === dono ? ' disabled' : ''}><span class="seg-f" aria-hidden="true"></span>${flor(x)}<span class="seg-n">${esc(QUEM[x])}</span>${x === dono ? '<span class="pac-at">atual</span>' : ''}</button>`).join('')}<small>Segure o nome por um instante para transferir.</small></div>` : ''}</div>` : '';
  // a flor abre só quando a ficha abre ou a responsável muda, não a cada atualização da página
  const vez = `${lead || chaveNome(n)}|${dono}`, abre = vez !== florVista; florVista = vez;
  el.innerHTML = `<div class="hist-com${abre ? ' abre' : ''}" data-resp="${FLOR[dono] ? dono : ''}">${flor(dono || '')}<div class="hc-t"><small>Responsável</small><strong>${dono ? esc(QUEM[dono] || dono) : 'Fora das listas de hoje'}</strong>${quem}</div>${gaveta && pode ? `<button type="button" class="pac-t" data-a="ficha-transf" data-id="${tt[0].id}" aria-label="Transferir para outra colega">${TROCA}</button>` : seta}</div>`;
  el.querySelectorAll('[data-seg="pac"]:not([disabled])').forEach(b => ligarSegurar(b, () => confirmarPac(b.dataset.para), () => toast('Segure o nome por um instante para transferir.'), true));
}
// o responsável do lead muda também no Kommo; se o Kommo não aceitar, a troca do aplicativo continua valendo
function responsavelNoKommo(lead, para) {
  const falhou = () => toast('A troca ficou no Tarefas. O Kommo não foi atualizado.');
  if (Number(lead) > 0) funcao({ acao: 'responsavel_kommo', lead: Number(lead), para }).then(r => { if (r && r.motivo === 'falhou') falhou(); }).catch(falhou);
}
// a troca de lista: quem recebe vê de quem veio; o motivo fica com a troca (sem tela de motivo: o Carlos pediu o gesto de segurar)
async function confirmarPac(para) {
  if (!histAtual || !para) return;
  const { lead, n } = histAtual;
  const tt = tarefaDeHoje(lead, n);
  const dono = tt ? tt[1].id : itemDaFicha(lead, n)?.dono || null;
  if (dono === para) return;
  ocupado++;
  try { await rpc('transferir_paciente', { p_chave: chave, p_lead: lead ? String(lead) : null, p_chave_nome: chaveNome(n), p_para: para, p_de: dono, p_porque: 'Transferida pela equipe' }); }
  catch (e) {
    toast(e.negado ? 'Este link não vale mais.' : e.code === 'PGRST202' ? 'A transferência ainda não foi liberada no banco.' : /já está/.test(e.message) ? `Já está com a ${QUEM[para]}.` : 'Não transferiu: confira a internet e toque de novo.');
    return;
  } finally { ocupado--; }
  pacAberto = false;
  toast(`Transferida para a ${QUEM[para]}. Ela vê de quem veio.`);
  responsavelNoKommo(lead, para);
  if (tt) await carregar(true);  // a tarefa de hoje foi junto para a lista de quem recebeu
  renderHistT();
  carregarFontes().then(() => { renderHistT(); redesenhar(); }).catch(() => {});
}
const algumaFolha = () => JANELAS.some(id => !$(id).hidden);
// Abrir e fechar qualquer janela (Carlos, 28/12: "deixa um fade bem elegante"): a janela e o véu mudam só de opacidade, juntos
// (tempos em app.css). O véu só apaga quando nenhuma janela continua aberta. Reabrir no meio do fade cancela o fechamento.
const JANELAS = ['qd', 'gav', 'hist', 'arv', 'iaf', 'folha'], FADE_FECHA = 220, janelaT = {};
function janelaAbre(el) {
  clearTimeout(janelaT[el.id]); delete janelaT[el.id];
  $('veu').hidden = false; el.hidden = false;
  if (!el.classList.contains('on')) void el.offsetWidth;  // parte da opacidade atual, também no meio de um fechamento
  $('veu').classList.add('on'); el.classList.add('on');
}
function janelaFecha(el, limpa) {
  if (el.hidden || janelaT[el.id]) return;
  el.classList.remove('on');
  if (!JANELAS.some(id => $(id).classList.contains('on'))) $('veu').classList.remove('on');
  janelaT[el.id] = setTimeout(() => { delete janelaT[el.id]; el.hidden = true; limpa?.(); if (!algumaFolha()) $('veu').hidden = true; }, FADE_FECHA);
}
function abrirHist(lead, n, auto, esp) {
  histAtual = { lead, n };
  pacAberto = false;
  const k = lead ? `${KOMMO_URL}/leads/detail/${encodeURIComponent(lead)}` : '';
  $('hh').innerHTML = `${esc(n || 'Histórico')}${iconesTipo(esp?.tp || null)}`;  // 23/12: ícones de tipo também no cabeçalho da ficha
  const espL = esp ? (() => { const m = minDesde(esp), j = esp.situacao?.janela; const txtJ = j ? (j.aberta ? `Restam ${fmtRestam(j.restaMin)} para responder` : 'Janela de 24 h fechada · use o modelo') : ''; return `<p class="hist-esp i-${corIdade(m)}"><i></i>Escreveu às ${hora(esp.desde)} e espera resposta há ${idadeEsp({ ...esp, minutos: m, horas: Math.floor(m / 60) })}${esp.etapa ? ` · ${esc(esp.etapa)}` : ''}</p>${j ? `<p class="jan-l ${j.aberta ? (j.restaMin <= 120 ? 'jan-urg' : 'jan-a') : 'jan-f'}">${txtJ}</p>` : ''}`; })() : '';
  // Transferir (Carlos, 23/12): a ficha mostra com quem está a paciente hoje e, de lá, leva à troca de lista
  $('histc').innerHTML = `${espL}<div id="falasEsp"></div><p class="hist-sub">${lead ? `<a class="lead" href="${k}" target="_blank" rel="noopener">#${esc(lead)}</a> · ` : ''}Últimos 90 dias, em todas as listas.</p><div id="histT"></div><div id="arvac"></div><section class="gch" id="gch" aria-live="polite"></section>${facciaDe(n)}<div class="acoes hist-a">${lead || ehPaciente(n) ? `<a class="copy kommo-abrir" href="${esc(hrefKommo(lead, n))}" target="_blank" rel="noopener">Abrir no Kommo</a>` : ''}<button class="link lil" data-a="hist-ia">Perguntar à IA</button></div><div id="histl"><div class="ia-load"><i></i><i></i><i></i></div></div><p class="vapp-r">Versão do aplicativo · v${VERSAO}</p>`;
  ligarSegurarTodos();
  renderHistT(); renderAcesso();
  janelaAbre($('hist'));
  abrirGanchos(n, auto, esp, lead);
  const eu = ++histCtl;
  rpc('tarefas_historico', { p_chave: chave, p_lead: lead || null, p_nome: n || null })
    .then(l => { if (eu === histCtl) $('histl').innerHTML = linhaTempo(l || []); })
    .catch(e => { if (eu === histCtl) $('histl').innerHTML = `<p class="ia-av">${e.code === 'PGRST202' ? 'O histórico aparece quando o banco for atualizado.' : e.negado ? 'Este link não vale mais.' : 'Não consegui ler o histórico agora. Confira a internet e tente de novo.'}</p>`; });
}
function fecharHist() {
  florVista = '';
  histCtl++; histAtual = null; fecharGanchos();
  janelaFecha($('hist'));
}
// ---------- ideias de gancho (Carlos, 11/12): tocar no nome traz 3 mensagens para puxar a conversa, sem digitar nada ----------
// Como na Abertura do Dia: cada mensagem abre com um gancho tirado do que a paciente já disse ou fez. Usa a mesma IA do
// "Pergunte à IA" (regras da KF no servidor), com o que o plano já sabe dela. Abre sozinho quando a tarefa dela está aberta
// na lista de quem olha; nos outros casos, um toque em "Criar ganchos". Fica guardado no aparelho até o fim do dia.
// erro da IA: sem internet (o fetch nem chega) é diferente de o servidor responder com erro (chave da IA, limite do dia...)
const erroIA = (e, ini) => e && e.message === 'acesso negado' ? 'Este link não vale mais.'
  : e instanceof TypeError ? `${ini} Confira a internet e tente de novo.`
  : /limite/i.test(e?.message || '') ? e.message
  : souDono() ? `${ini} A IA está fora do ar no servidor; confira a chave da IA no Supabase.` : `${ini} A IA está fora do ar no servidor; tente de novo mais tarde e, se continuar, avise o Carlos.`;
const GK = 'kf-ganchos2';  // 23/12: chave nova; sugestões guardadas antes (v71 e antes) não voltam
let gch = null, gCtl = null, gSeq = 0;
const chaveG = n => String(n || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
// respostas da IA guardadas valem só para o mesmo dia e a mesma versão: regra nova descarta as antigas (28/12)
function ganchosGuardados() { try { const g = JSON.parse(localStorage.getItem(GK)) || {}; return g.data === D?.data && g.v === VERSAO ? g.itens || {} : {}; } catch (e) { return {}; } }
function guardarGanchos(k, r) { try { const it = ganchosGuardados(); it[k] = r; localStorage.setItem(GK, JSON.stringify({ data: D.data, v: VERSAO, itens: it })); } catch (e) {} }
// a tarefa dela que dá o contexto: a aberta primeiro, e a da lista de quem olha antes das outras
// com o número do lead dos dois lados, a tarefa de outra pessoa de mesmo nome não vale (28/12)
function tarefaDe(n, lead) {
  let melhor = null, nota = -1;
  for (const p of D?.pessoas || []) for (const t of p.tarefas) {
    if (!t.dados?.n || !mesmoNome(t.dados.n, n)) continue;
    if (lead && t.dados.lead && String(t.dados.lead) !== String(lead)) continue;
    const v = (t.estado === 'aberta' ? 2 : 0) + (p.id === D.eu.id ? 1 : 0);
    if (v > nota) { nota = v; melhor = { t: vis(t, p), p }; }
  }
  return melhor;
}
const ANG_K = 'kf-angulos-usados';
// nomes dos ângulos das últimas sugestões neste aparelho (só o nome do ângulo, sem dados da paciente)
function angulosUsados() { try { return JSON.parse(localStorage.getItem(ANG_K)) || []; } catch (e) { return []; } }
function lembrarAngulos(nomes) { try { localStorage.setItem(ANG_K, JSON.stringify([...new Set([...nomes, ...angulosUsados()].filter(Boolean))].slice(0, 12))); } catch (e) {} }
function evitarAngulos() { const a = angulosUsados(); return a.length ? `Evite estes ângulos já usados nas últimas sugestões, mesmo com outras palavras: ${a.join('; ')}.` : ''; }
function pedidoGanchos(t, n, esp, texto = '') {
  const l = !esp && texto ? [`Mensagem que a pessoa escreveu (colada pela equipe): """${texto}""". Responda ao que a pessoa escreveu, com as palavras dela: nenhum gancho pode fugir da abertura que a pessoa deu. Se ela procura curso ou mentoria, siga o padrão de cursos das regras (projeto previsto, a princípio, para 2027; lista de espera; perguntar se quer entrar). Se procura outra coisa que não é tratamento, não invente o que a clínica oferece: acolha o pedido e pergunte o que a pessoa busca. Três respostas curtas, cada uma com uma pergunta aberta.`] : esp ? [pedidoEsp(esp, n).replace('Não tenho o texto da mensagem recebida; não invente o que foi dito.', texto ? `Mensagem que a pessoa escreveu (colada pela equipe): """${texto}""". Responda ao que a pessoa perguntou, com as palavras dela: nenhum gancho pode fugir da abertura que a pessoa deu. Se ela procura curso ou mentoria, siga o padrão de cursos das regras (projeto previsto, a princípio, para 2027; lista de espera; perguntar se quer entrar). Se procura outra coisa que não é tratamento, não invente o que a clínica oferece: acolha o pedido e pergunte o que a pessoa busca.` : 'Não tenho o texto da mensagem recebida; não invente o que foi dito.')] : ['Não há mensagem nova para responder. Quero 3 ideias de gancho para começar ou retomar a conversa hoje, como na Abertura do Dia: cada mensagem abre com um gancho tirado do que já foi dito ou feito, nunca inventado. Se faltar assunto, use o motivo do contato e a próxima data possível.'];
  // 23/12: com esp, pedidoEsp já traz a regra certa (REGRAS_PRIMEIRO ou REGRAS_CAD); não repetir a cadência fixa aqui
  if (!t?.casa && !esp) l.push(REGRAS_CAD);
  if (!esp && evitarAngulos()) l.push(evitarAngulos());
  if (t?.m) l.push(`Mensagem que o plano sugeriu (pode melhorar): "${t.m}"`);
  if (t?.nt) l.push(`Nota do plano: ${t.nt}`);
  if (t?.w) l.push(`Cuidado: ${t.w}`);
  const c = t?.casa;
  if (c) l.push(`Paciente da casa: ${[c.tipo, c.procedimento, c.ultima ? 'última visita em ' + c.ultima : '', c.visitas ? c.visitas + ' visitas' : ''].filter(Boolean).join(', ')}.`);
  const ag = F?.agenda ? F.agenda.itens.filter(a => a.p && mesmoNome(a.p, n)) : [];
  if (ag.length) l.push(`No Faccia: ${ag.slice(0, 2).map(a => `${a.dia} às ${a.h}, ${a.tipo}`).join('; ')}.`);
  return l.join('\n');
}
// quem está esperando resposta (Carlos, 11/12): três respostas para mandar agora, cada uma com um objetivo.
// O servidor só lê os dados do Kommo (etapa, hora), não o texto da mensagem; por isso a IA não inventa o que foi dito.
// 23/12: ângulo de partida por pessoa e por mensagem (antes, todas recebiam o mesmo trio e a mesma abertura).
const ANG_ESP = ['uma pergunta curiosa sobre o que trouxe a pessoa agora',
  'um próximo passo pequeno, sem falar de valor',
  'perguntar o que a pessoa imagina para o resultado',
  'um convite com dois horários ([dia A] ou [dia B])',
  'tranquilizar a dúvida mais provável, sem prometer resultado',
  'perguntar o que a pessoa já tentou ou pesquisou antes',
  'perguntar qual é a melhor hora para a conversa continuar'];
function anguloEsp(n, desde) {
  const h = [...`${String(n || '')}|${String(desde || '')}`].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return ANG_ESP[h % ANG_ESP.length];
}
// contato novo, sem nota "Falado": o pedido não traz o roteiro fixo de valor e convite (23/12)
const ORIGEM_TXT = { trafego: 'tráfego pago (anúncio)', bio: 'bio da Dra. Kamila no Instagram', casa: 'paciente da casa (já fez atendimento)' };
const REGRAS_PRIMEIRO = 'Sem registro da equipe: uma pergunta aberta por mensagem, responder primeiro ao que foi dito e sem valor da consulta nesta mensagem. O convite só entra se o ângulo pedir. Não comece com "Obrigada por procurar" nem com fórmula de boas-vindas.';
function pedidoEsp(x, n) {
  const m = minDesde(x), nome = nomeBonito(String(n || '').trim()).split(/\s+/)[0] || 'A pessoa';
  const primeiro = !x.conversou && !x.situacao?.falado;  // sem registro da equipe: a cadência fixa não entra
  return [`${nome} escreveu no Kommo às ${hora(x.desde)} e ainda espera resposta (há ${idadeEsp({ ...x, minutos: m, horas: Math.floor(m / 60) })}).${x.etapa ? ` Etapa no Kommo: ${x.etapa}.` : ''}${x.novo ? ' É um contato novo.' : ''}${x.situacao ? ` ${x.situacao.frase}${x.situacao.falado ? ` A equipe registrou no Kommo: "${x.situacao.falado}".` : ''} ${x.situacao.passo}` : ''}`,
    (x.situacao?.janela?.aberta === false ? 'Não tenho o texto da mensagem recebida; não invente o que foi dito. A janela de 24 h está fechada: a resposta é o modelo aprovado sugerido na situação. Depois, dê 3 ganchos livres para quando a pessoa responder, cada um com um objetivo diferente:' : 'Não tenho o texto da mensagem recebida; não invente o que foi dito. Quero 3 respostas curtas para mandar agora, cada uma com um objetivo diferente:'),
    'Escolha 3 ângulos diferentes entre si, pensados para o que foi dito e feito. Não use um trio fixo: valor e convite com horários só entram quando o ângulo pedir, e seguem as regras. Cada mensagem termina com uma pergunta aberta. Não peça desculpas pela demora: a equipe pode já ter conversado com a pessoa fora deste registro. Diversidade: as três mensagens têm aberturas diferentes, e no máximo uma delas fala de data, horário ou da consulta. Não comente o horário em que a pessoa escreveu. Se a pessoa ainda não respondeu à equipe, não diga que a resposta chegou: ela escreveu primeiro.',
    evitarAngulos(),
    `Ângulo de partida para esta pessoa: ${anguloEsp(n, x.desde)}. Use como ponto de partida, com as suas palavras.`,
    `Origem: ${ORIGEM_TXT[x.origem] || 'não informada'}. Personalize o ângulo por isso, sem dizer à paciente de onde ela veio.`,
    x.conversou ? 'A equipe já respondeu antes da última mensagem recebida: não é primeiro contato. Não repita a queixa nem o valor da consulta, não peça desculpas e continue o que já foi tratado.' : '',
    primeiro ? REGRAS_PRIMEIRO : REGRAS_CAD].filter(Boolean).join('\n');
}
function abrirGanchos(n, auto, esp, lead) {
  gCtl?.abort(); gSeq++;
  if (!n || !ehPaciente(n)) { gch = null; desenharGanchos(); return; }
  // quem já recebeu resposta da equipe sai de "Esperando": a ficha não mostra mais as respostas de espera (nem o pedido de desculpas)
  if (esp && !esperandoIds().includes(chaveEsp(esp))) esp = null;
  const ld = esp?.id || lead || null, ach = tarefaDe(n, ld);
  // a resposta de espera vale só para aquela mensagem (hora em que a pessoa escreveu): uma nova mensagem gera outra
  // a chave leva o número do lead: duas pessoas de mesmo nome não dividem respostas guardadas
  const kn = chaveG(n) + (ld ? ':' + ld : ''), k = esp ? 'esp:' + (esp.desde || '') + ':' + kn : kn;
  // o número do lead é o da própria pessoa (28/12): em Esperando ele vem em esp.id. Sem ele, duas pessoas de mesmo nome se confundem
  gch = { k, n, lead: ld, esp: esp || null, t: ach?.t || null, r: ganchosGuardados()[k] || null, sel: 0, carregando: false, erro: null, texto: '', qual: null };
  // 27/12: na espera a IA não lê a mensagem (plano Advanced). Respostas guardadas sem o texto colado não valem mais.
  if (!gch.r?.comTexto) gch.r = null;
  if (gch.r) gch.sel = Number(gch.r.recomendada) || 0;
  const minha = ach && ach.p.id === D.eu.id && ach.t.estado === 'aberta' && podeMarcar(ach.p);
  const semIA = !!(esp?.situacao?.janela && esp.situacao.janela.aberta === false);  // janela fechada: nada de IA
  // 27/12: a IA só gera depois de ler a mensagem. Na espera, o servidor lê a conversa no Kommo (plano Pro); sem leitura, a equipe cola
  if (!gch.r && !semIA && esp?.talk) criarGanchos(true); else desenharGanchos();
  if (esp?.falasAtrasadas && esp.talk) atualizarFalasAoVivo(esp);  // cache atrás da última mensagem: a ficha lê a conversa agora
}
// "Já conversamos": a paciente sai de Esperando (volta sozinha se a pessoa escrever de novo). Nada muda no Kommo.
async function marcarJaConversamos() {
  const e = gch?.esp; if (!e?.id) return;
  try {
    await funcao({ acao: 'ja_conversamos', lead: e.id, nota: '' });
    if (F?.sinais) { F.sinais.aguardando = (F.sinais.aguardando || []).filter(x => x.id !== e.id); F.sinais.semRetorno = (F.sinais.semRetorno || []).filter(x => x.id !== e.id); }
    fecharGanchos(); toast(`${String(e.nome).split(/\s+/)[0]} sai da espera. Se a pessoa escrever de novo, volta.`);
    desenharGanchos(); carregar(true);
  } catch (err) { if (gch) { gch.erro = erroIA(err, 'Não consegui marcar agora. Tente de novo.'); desenharGanchos(); } }
}
function fecharGanchos() { gCtl?.abort(); gSeq++; gch = null; }
// Qualificação para o Faccia (28/12, Carlos): rascunho lido da conversa, para a Comercial conferir e colar. Nada é gravado.
const QUAL_ROT = [['interesse', 'Interesse'], ['ja_fez_outra_clinica', 'Já fez em outra clínica'], ['alergia', 'Alergia citada'], ['forma_pagamento', 'Forma de pagamento'], ['possibilidade_pagamento', 'Possibilidade de pagamento'], ['prazo_ou_evento', 'Prazo ou evento'], ['momento_de_vida', 'Momento de vida (dito pela pessoa)']];
const QUAL_BOLINHA = { verde: 'verde', amarelo: 'amarela', vermelho: 'vermelha' };
const QUAL_NAO = { interesse: 'interesse', ja_fez_outra_clinica: 'se já fez em outra clínica', alergia: 'alergia', forma_pagamento: 'forma de pagamento', possibilidade_pagamento: 'possibilidade de pagamento', prazo_ou_evento: 'prazo ou evento', momento_de_vida: 'momento de vida' };
const QUAL_ORIGEM = { 'tráfego pago': 'Origem: tráfego pago', 'bio da Dra. Kamila': 'Origem: bio da Dra. Kamila', 'da casa': 'Origem: já é da casa' };
function textoQualificacao(r, origem, faccia) {
  const linhas = QUAL_ROT.filter(([k]) => r[k]).map(([k, l]) => `${l}: ${r[k]}`);
  if (origem) linhas.push(QUAL_ORIGEM[origem] || `Origem: ${origem}`);
  if (faccia?.comercial) linhas.push(`Bolinha no Faccia: ${QUAL_BOLINHA[faccia.comercial]} (comercial)`);
  if (r.cor_sugerida) linhas.push(`Cor sugerida: ${QUAL_BOLINHA[r.cor_sugerida]}${r.motivo_cor ? `. ${r.motivo_cor}` : ''}`);
  return linhas.join('\n');
}
async function criarQualificacao() {
  const g = gch;
  if (!g?.esp?.talk || g.qual?.carregando) return;
  g.qual = { carregando: true };
  desenharGanchos();
  try {
    const out = await funcao({ acao: 'qualificacao', talk: g.esp.talk, lead: g.lead || null, nome: g.n });
    if (gch !== g) return;
    if (out.erro) g.qual = { erro: out.erro };
    else if (out.semTexto) g.qual = { erro: 'Não há texto recente da paciente para qualificar. Confira a conversa no Kommo.' };
    else g.qual = { r: out.r, texto: textoQualificacao(out.r, out.origem, out.faccia), origem: out.origem, faccia: out.faccia };
  } catch (e) {
    if (gch === g) g.qual = { erro: erroIA(e, 'Não consegui montar agora. Tente de novo.') };
  }
  desenharGanchos();
}
function htmlQualificacao() {
  if (!gch?.esp?.talk) return '';
  const q = gch.qual;
  let c;
  if (!q) c = `<p class="gch-s">Monta um rascunho a partir da conversa, para a Comercial conferir e colar no Faccia. Não grava nada.</p><div class="acoes gch-main"><button class="copy" data-a="qual-criar">Montar rascunho</button></div>`;
  else if (q.carregando) c = `<p class="gch-s">Lendo a conversa…</p><div class="ia-load"><i></i><i></i><i></i></div>`;
  else if (q.erro) c = `<p class="gch-s">${esc(q.erro)}</p><div class="acoes gch-main"><button class="copy" data-a="qual-criar">Tentar de novo</button></div>`;
  else {
    const r = q.r, f = q.faccia;
    const campos = QUAL_ROT.filter(([k]) => r[k]).map(([k, l]) => `<div class="qual-c"><dt>${esc(l)}</dt><dd>${esc(r[k])}</dd></div>`).join('');
    const nao = QUAL_ROT.filter(([k]) => !r[k]).map(([k]) => QUAL_NAO[k]);
    const bol = f?.comercial ? `Bolinha no Faccia: ${QUAL_BOLINHA[f.comercial]} (comercial)` : 'Faccia: sem bolinha da comercial ainda';
    c = campos
      ? `<dl class="qual-l">${campos}</dl>
      ${nao.length ? `<p class="qual-n">Não disse: ${esc(nao.join(', '))}</p>` : ''}
      <div class="qual-m">${q.origem ? `<p>${esc(QUAL_ORIGEM[q.origem] || '')}</p>` : ''}<p>${esc(bol)}</p>${r.cor_sugerida ? `<p><b>Cor sugerida: ${esc(QUAL_BOLINHA[r.cor_sugerida])}</b>${r.motivo_cor ? ` · ${esc(r.motivo_cor)}` : ''}</p>` : ''}</div>
      <div class="acoes gch-main"><button class="copy" data-a="qual-copiar">Copiar rascunho</button></div>
      <p class="ia-av">Rascunho da IA. Confira antes de colar no Faccia.</p>`
      : `<p class="gch-s">A pessoa ainda não disse o que procura. Nada foi preenchido.</p>
      <p class="qual-n">Não disse: ${esc(nao.join(', '))}</p>
      <p class="ia-av">Rascunho da IA. Confira antes de colar no Faccia.</p>`;
  }
  return `<section class="qual" aria-label="Qualificação para o Faccia"><h3>Qualificação para o Faccia</h3>${c}</section>`;
}
function copiarQualificacao(btn) {
  const txt = gch?.qual?.texto; if (!txt || !btn) return;
  const rot = btn.textContent;
  Promise.resolve().then(() => navigator.clipboard.writeText(txt)).then(() => {
    btn.textContent = 'Copiado ✓'; btn.classList.add('ok');
    setTimeout(() => { btn.textContent = rot; btn.classList.remove('ok'); }, 2200);
  }).catch(() => { btn.textContent = 'Não consegui copiar'; setTimeout(() => { btn.textContent = rot; }, 2200); });
}
async function criarGanchos(forcar) {
  if (gch?.esp?.situacao?.janela?.aberta === false) { desenharGanchos(); return; }  // janela fechada: a IA não escreve
  if (!gch) return;
  const ler = !gch.texto?.trim() && !!gch.esp?.talk && !gch.semLeitura;
  if (!gch.texto?.trim() && !ler) { gch.erro = 'Cole a mensagem da pessoa para responder com base nela.'; desenharGanchos(); return; }
  const g = gch, eu = ++gSeq;
  if (!forcar && g.r) { desenharGanchos(); return; }
  gCtl?.abort(); gCtl = new AbortController();
  g.carregando = true; g.erro = null; desenharGanchos();
  const t = g.t, ctx = { n: g.n, x: t?.x || '', s: t?.s || '', i: t?.i || '' };
  try {
    const out = await funcao({ acao: 'ia', pergunta: pedidoGanchos(t, g.n, g.esp, (g.texto || '').trim()), contexto: ctx, ...(ler ? { ler: true, talk: g.esp.talk } : {}) }, gCtl.signal);
    if (eu !== gSeq) return;
    // sem leitura (plano sem acesso, conversa só com áudio ou função antiga): a ficha pede para colar, sem mostrar sugestão
    if (ler && !out.lido) { g.semLeitura = true; g.carregando = false; g.erro = out.erro || null; desenharGanchos(); return; }
    const ab = (out.r?.abordagens || []).filter(a => a && a.mensagem && !/obrigad[ao] por (nos )?procurar|obrigad[ao] por entrar em contato/i.test(a.mensagem));
    if (out.erro) g.erro = out.erro;
    else if (ab.length) { g.r = { ...out.r, abordagens: ab, comTexto: true, trecho: out.lido?.trecho || (g.texto || '').trim().slice(0, 140), doKommo: !!out.lido, ouvidos: out.lido?.ouvidos || null, escritos: out.lido?.escritos }; g.sel = Math.min(Math.max(Number(out.r.recomendada) || 0, 0), ab.length - 1); guardarGanchos(g.k, g.r); lembrarAngulos(ab.map(a => a.nome)); }
    else g.erro = out.r?.conduta || 'A IA não trouxe ganchos para este caso. Tente de novo.';
  } catch (e) {
    if (eu !== gSeq || (e && e.name === 'AbortError')) return;
    g.erro = erroIA(e, 'Não consegui criar agora.');
  }
  g.carregando = false; desenharGanchos();
}
// Fala completa logo depois do cabeçalho da ficha, antes de Responsável (28/12). Áudio transcrito tem marca discreta.
function falasEsperaHTML(x) {
  if (!x) return '';
  if (x.falasFalhou) return '<section class="fala-bloco"><h3>O que a pessoa disse</h3><p class="fala-aviso">Não consegui ler a conversa agora. Abra no Kommo.</p></section>';
  if (x.falasAtrasadas) return '<section class="fala-bloco"><h3>O que a pessoa disse</h3><p class="fala-aviso">Lendo a conversa no Kommo…</p></section>';
  const f = x.falas || [];
  if (!f.length) return '';
  const itens = f.map(t => t.texto
    ? `<p class="fala-item">${t.transcrito ? '<span class="fala-tag">áudio transcrito</span> ' : ''}${esc(t.texto)}</p>`
    : `<p class="fala-aviso">${esc(MIDIA_NOME[t.tipo] || (t.tipo === 'voice' || t.tipo === 'audio' ? 'Mandou um áudio, ainda sem texto' : 'Mandou uma mensagem'))}</p>`).join('');
  const mais = x.falasDeFora ? '<p class="fala-aviso">Há mais mensagens antigas no Kommo, antes destas.</p>' : '';
  return `<section class="fala-bloco"><h3>O que a pessoa disse</h3>${itens}${mais}</section>`;
}
async function atualizarFalasAoVivo(esp) {
  try {
    const r = await funcao({ acao: 'falas_ao_vivo', talk: esp.talk }, AbortSignal.timeout(15000));
    if (!gch || gch.esp !== esp) return;  // a ficha mudou enquanto lia
    if (r.atrasado) throw new Error('sem leitura');
    Object.assign(esp, { falas: r.falas || [], falasDeFora: r.deFora || 0, audiosSemTexto: r.audiosSemTexto || 0, falasAtrasadas: false, falasFalhou: false });
  } catch (e) {
    if (gch && gch.esp === esp) Object.assign(esp, { falasAtrasadas: false, falasFalhou: true });
  }
  desenharFalas();
}
function desenharFalas() { const f = $('falasEsp'); if (f) f.innerHTML = falasEsperaHTML(gch?.esp || null); }
// Leitura da conversa (28/12, Carlos): o check é do que foi lido; o fone, logo abaixo, só quando um áudio foi ouvido
// (transcrito) e entrou na sugestão. Resposta guardada sem o dado de áudio não mostra o fone.
function gchLido(r, esp) {
  // a citação some quando a caixa "O que a pessoa disse" já mostra a mesma fala (Carlos, 28/12: sem repetir o trecho)
  const norm = x => String(x || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const caixa = norm((esp?.falas || []).map(f => f && f.texto || '').join(' '));
  const citacao = !(r.doKommo && norm(r.trecho) && caixa.includes(norm(r.trecho)));
  const ou = r.ouvidos || {}, np = Number(ou.paciente) || 0, ne = Number(ou.equipe) || 0;
  const plural = n => n > 1 ? 'áudios' : 'áudio';
  const quem = [np && `${np} ${plural(np)} da pessoa`, ne && `${ne} ${plural(ne)} da equipe`].filter(Boolean).join(' e ');
  const soAudio = r.doKommo && r.escritos === 0;  // conversa sem texto escrito pela pessoa: o título não diz que ela escreveu
  const titulo = r.doKommo ? (soAudio ? 'Li no Kommo o que a pessoa disse' : 'Li no Kommo o que a pessoa escreveu') : 'Li a mensagem que você colou';
  const check = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';
  const fone = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/></svg>';
  return `<div class="gch-lido"><span class="gch-ok" aria-hidden="true">${check}</span><span class="gch-lido-t"><b>${titulo}</b>${citacao ? `<i>“${esc(r.trecho || '')}”</i>` : ''}</span>${quem ? `<span class="gch-ear" role="img" aria-label="Ouviu áudio: ${esc(quem)}">${fone}</span><span class="gch-ouviu">Escutei ${esc(quem)}</span>` : ''}</div>`;
}
function desenharGanchos() {
  desenharFalas();
  const el = $('gch'); if (!el) return;
  if (!gch) { el.hidden = true; return; }
  el.hidden = false;
  const nome = esc(String(gch.n).trim().split(/\s+/)[0]), ab = gch.r?.abordagens || [];
  const sit = gch.esp?.situacao;
  // Janela de 24 h fechada (Carlos, 26/12): texto livre não chega à paciente. Sem respostas da IA: só o modelo aprovado,
  // o "Abrir no Kommo" e uma linha curta. Quando a pessoa responder e a janela reabrir, as respostas voltam aqui.
  const fechada = !!(gch.esp && sit?.janela && sit.janela.aberta === false);
  let h = ((gch.esp || true) ? (sit?.modelo_texto ? '<h3>Mande este modelo agora</h3>' : (fechada ? '<h3>Janela de 24 h fechada</h3>' : (ab.length && gch.r?.comTexto ? '<h3>Respostas para mandar agora</h3>' : '<h3>Responder com a mensagem da pessoa</h3>'))) : '<h3>Responder com a mensagem da pessoa</h3>');
  if (sit?.modelo_texto) h += `<div class="modelo"><div class="modelo-n"><b>${esc(sit.modelo).replace(/_/g, '_\u200b')}</b>${sit.modelo_aprovado ? '<span class="selo" aria-label="Modelo aprovado pela Meta">Modelo Meta ✓</span>' : ''}<button class="mini" type="button" data-a="copiar-nome" data-nome="${esc(sit.modelo)}">Copiar nome</button></div><div class="msg">${esc(sit.modelo_texto)}</div></div>`;
  if (sit?.modelo_texto && !fechada) h += '<h3 class="gch-quando">Quando a pessoa responder</h3>';
  // 26/12 (Carlos, recorte do PR 118): "Falado" é uma peça só, no canto direito da linha de ações secundárias; "Outras ideias" fica à esquerda, leve
  const falado = gch.esp && gch.esp.id ? `<button type="button" class="segurar gch-falado" id="gchja" aria-label="Falado: já conversamos com a pessoa"><span class="seg-f" aria-hidden="true"></span><span class="seg-t" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.2 4.2L19 7"/></svg><span class="seg-n">Falado</span></span></button>` : '';
  if (fechada) h += `<p class="gch-s">A conversa só reabre com modelo aprovado pela Meta. Quando a pessoa responder, as respostas voltam aqui.</p><div class="acoes gch-main"><a class="copy kommo-abrir" href="${esc(hrefKommo(gch.lead, gch.n))}" target="_blank" rel="noopener">Abrir no Kommo</a></div><div class="gch-sec">${falado}</div>`;
  else if (gch.carregando) h += `<p class="gch-s">${gch.esp ? `Lendo o que ${nome} escreveu…` : `Pensando em três jeitos de puxar a conversa com ${nome}…`}</p><div class="ia-load"><i></i><i></i><i></i></div><div class="gch-sec">${falado}</div>`;
  else if (ab.length) {
    const rec = Math.min(Math.max(Number(gch.r.recomendada) || 0, 0), ab.length - 1), sel = Math.min(gch.sel, ab.length - 1), a = ab[sel];
    h += `<div class="ganchos" role="radiogroup" aria-label="Escolha o gancho">${ab.map((x, k) => `<button role="radio" aria-checked="${k === sel}" data-gab="${k}">${esc(x.nome)}${k === rec ? '<span class="gch-star" aria-hidden="true"> ★</span>' : ''}</button>`).join('')}</div>
      ${gch.r?.comTexto ? gchLido(gch.r, gch.esp) : ''}
      <div class="msg" id="gchmsg">${esc(a.mensagem)}</div>
      <div class="acoes gch-main"><a class="copy kommo-abrir" href="${esc(hrefKommo(gch.lead, gch.n))}" target="_blank" rel="noopener" data-cop="gancho" data-ideia="ia">Copiar e abrir no Kommo</a></div>
      <div class="gch-sec"><button class="link lil" data-a="gch-outras">Outras ideias</button>${falado}</div>`;
  } else h += `<p class="gch-s">${gch.erro ? esc(gch.erro) : `Não consegui ler no Kommo o que ${nome} escreveu. Cole a mensagem aqui para a IA ler antes de responder.`}</p><div class="gch-txt"><textarea id="gchtxt" rows="3" maxlength="600" aria-label="Mensagem da pessoa" placeholder="Cole a mensagem da pessoa">${esc(gch.texto || '')}</textarea></div><div class="acoes gch-main"><button class="copy" data-a="gch-criar">Criar respostas</button></div><p class="ia-av">Pedido de curso ou mentoria? É um projeto previsto, a princípio, para 2027. Ofereça a lista de espera, sem prometer data, conteúdo nem preço.</p><div class="gch-sec">${falado}</div>`;
  // 26/12 (diagramação): a nota da IA vai ao pé da resposta, em tom de rodapé, depois de "Falado"
  if (ab.length && !fechada && !gch.carregando) h += `<p class="ia-av">Sugestão da IA com as regras da KF. Leia antes de enviar.${gch.esp ? ' A IA responde ao que a pessoa escreveu.' : ''}</p>`;
  h += horariosBloco(gch.n, gch.esp);  // 29/12: depois da resposta da IA, nunca antes
  h += htmlQualificacao();
  el.innerHTML = h;
  // 25/12: com resposta pronta, o "Abrir no Kommo" da ficha some: a resposta já traz o botão de copiar e abrir
  const hk = document.querySelector('#hist .hist-a .kommo-abrir'); if (hk) hk.hidden = !!(gch && (ab.length || fechada));
  const hia = document.querySelector('#hist [data-a="hist-ia"]'); if (hia) hia.hidden = fechada;  // janela fechada: sem "Perguntar à IA"
  $('gchtxt')?.addEventListener('input', e => { if (gch) gch.texto = e.target.value; });
  ligarSegurar($('gchja'), marcarJaConversamos);
}
// Segurar para confirmar (Carlos, 22/12): o que não tem volta (Falado, transferir, não concordar, abrir a ficha pelo banner)
// só vale se a pessoa segurar até o fim. Soltar antes cancela; no toque rápido o botão mostra "Segure" (ou avisa, se houver
// aoTocar). Mexer o dedo (rolagem) cancela. Teclado: Espaço ou Enter, segurados. O tempo fica só aqui.
const SEGURAR_MS = 1600;
// no começo do toque o dedo ainda pode estar rolando a página; passado isso, tremer ou escorregar um pouco não cancela (23/12)
const ROLA_MS = 250, longe = (e, x, y, desde) => Math.hypot(e.clientX - x, e.clientY - y) > (Date.now() - desde < ROLA_MS ? 10 : 48);
function ligarSegurar(b, fazer, aoTocar, peso = false) {
  if (!b || b._lig) return; b._lig = true;
  const DUR = SEGURAR_MS;
  const pausa = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const f = b.querySelector('.seg-f'), n = b.querySelector('.seg-n'), rot = n ? n.textContent : '';
  let t = null, feito = false, x0 = 0, y0 = 0, t0 = 0;
  // peso (Carlos, 23/12): começa resistente, acelera e, se soltar antes, o preenchimento volta devagar
  const pronto = () => { clearTimeout(t); t = null; b.classList.remove('segurando'); if (peso && !feito && !pausa) { f.style.transition = 'transform 320ms cubic-bezier(.2,.8,.2,1)'; } else f.style.transition = 'none'; f.style.transform = 'scaleX(0)'; };
  const dica = () => { if (aoTocar) return aoTocar(); n.textContent = 'Segure'; clearTimeout(b._dica); b._dica = setTimeout(() => { n.textContent = rot; }, 1300); };
  const comeca = (x, y) => {
    if (feito || t) return;
    x0 = x; y0 = y; t0 = Date.now();
    b.classList.add('segurando');
    f.style.transition = 'none'; f.style.transform = 'scaleX(0)'; void f.offsetWidth;
    f.style.transition = pausa ? 'none' : peso ? `transform ${DUR}ms cubic-bezier(.62,0,.8,.36)` : `transform ${DUR}ms linear`;
    f.style.transform = 'scaleX(1)';
    t = setTimeout(() => { t = null; feito = true; b.classList.remove('segurando'); if (peso) b.classList.add('confirmado'); b.disabled = true; fazer(); }, DUR);
  };
  const solta = () => { if (feito || !t) return; pronto(); dica(); };
  // iPhone: o toque longo abriria a seleção de texto e cancelaria o segurar. Só nos nomes do pop-up, onde não se rola a página
  if (peso) b.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  b.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button !== 0) return; comeca(e.clientX, e.clientY); });
  b.addEventListener('pointermove', e => { if (t && longe(e, x0, y0, t0)) pronto(); });
  b.addEventListener('touchmove', e => { if (e.cancelable && t && Date.now() - t0 >= ROLA_MS) e.preventDefault(); }, { passive: false });
  b.addEventListener('pointerup', solta);
  b.addEventListener('pointerleave', () => { if (!feito) pronto(); });
  b.addEventListener('pointercancel', () => { if (!feito) pronto(); });
  b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); comeca(0, 0); } });
  b.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); solta(); } });
  b.addEventListener('blur', () => { if (!feito) pronto(); });
}
// botões de envio que pedem segurar (data-seg="sub"): o segurar envia o formulário
function ligarSegurarTodos() {
  // o segurar completo desativa o botão, e o envio ignora botão desativado: reativa antes de enviar. Toque rápido ou Enter não envia
  document.querySelectorAll('button.segurar[data-seg="sub"]').forEach(b => {
    if (!b._lig) b.addEventListener('click', e => e.preventDefault());
    ligarSegurar(b, () => { b.disabled = false; b.form?.requestSubmit(b); });
  });
}
// enquanto alguém segura um botão, a tela não se redesenha: trocar o botão no meio perderia o gesto. Redesenha ao soltar
let esperaSoltar = null;
const segurando = () => !!document.querySelector('.segurando,.solte');
function adiaRedesenho() {
  if (!segurando()) return false;
  const ate = Date.now() + 15e3;
  esperaSoltar ??= setInterval(() => {
    if (segurando() && Date.now() < ate) return;
    clearInterval(esperaSoltar); esperaSoltar = null;
    document.querySelectorAll('.segurando,.solte').forEach(x => x.classList.remove('segurando', 'solte'));
    if (D) redesenhar(); if (histAtual) renderHistT();
  }, 150);
  return true;
}
// Nunca por window.open: depois de um toque longo, o iPhone não conta o soltar como toque e pergunta se o site pode abrir
// uma janela (Carlos, 23/12, v84). No iPhone o endereço abre sem janela nova: pelo ícone da Tela de Início, o Kommo aparece
// por cima do Tarefas; no Safari comum, abre no lugar dele e o voltar traz de volta. Nos outros aparelhos, em outra aba.
const noIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
function irPara(url) {
  if (noIOS()) { guardarTela(); location.href = url; return; }
  const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.click();
}
function linhaTempo(l) {
  if (!l.length) return '<p class="vazio-p">Nada registrado no plano do dia nos últimos 90 dias.</p>';
  const ev = l.flatMap(t => t.eventos), fe = l.filter(t => t.estado === 'feita').length, ad = ev.filter(e => e.estado === 'adiada').length, de = ev.filter(e => (e.motivo || '').startsWith('desfeito: ')).length, mu = l.reduce((n, t) => n + t.ajustes.length, 0);
  let h = `<div class="cn hist-cn"><i class="g">${fe}<small>feitas</small></i><i class="a">${ad}<small>adiadas</small></i><i>${mu}<small>mudanças</small></i>${de ? `<i class="r">${de}<small>desfeitas</small></i>` : ''}</div>`;
  for (const t of l) {
    const itens = [];
    itens.push({ em: null, c: 'base', h: t.combinado ? 'Voltou no dia combinado' : t.atrasada ? 'Veio atrasada do dia anterior' : 'Entrou no plano', d: '', x: t.x || '' });
    const agenda = t.ajustes.filter(a => a.campo === 'agenda');
    for (const e of t.eventos) {
      if (e.estado === 'adiada' && agenda.some(a => Math.abs(Date.parse(a.em) - Date.parse(e.em)) < 5000)) continue;
      const des = (e.motivo || '').startsWith('desfeito: ');
      itens.push({ em: e.em, c: e.estado === 'feita' ? 'g' : e.estado === 'adiada' ? 'a' : des ? 'r' : '', h: `${esc(e.quem)} ${e.estado === 'feita' ? 'fez' : e.estado === 'adiada' ? 'adiou' : des ? 'desfez o feito' : 'voltou para hoje'}`, d: des ? e.motivo.slice(10) : e.motivo || '' });
    }
    for (const a of t.ajustes) {
      const nota = a.campo === 'agenda' && (a.para || '').startsWith('nota');
      const o = a.campo === 'pessoa' ? `transferiu ${a.de && a.quem !== QUEM[a.de] ? `da lista da ${esc(QUEM[a.de] || a.de)} ` : ''}para a ${esc(QUEM[a.para] || a.para)}` : a.campo === 'nivel' ? `mudou a prioridade: ${esc(rotNivel(a.de))} → ${esc(rotNivel(a.para))}` : a.campo === 'm' ? 'reescreveu a mensagem' : nota ? 'adiou com nota' : `reagendou para ${esc(dataCurta((a.para || '').replace('reagendar:', '')))}`;
      const av = a.pendencia ? (a.aval === 'ok' ? 'Carlos concordou' : a.aval === 'nao' ? `Carlos não concordou${a.aval_porque ? ': ' + a.aval_porque : ''}` : 'Espera a avaliação do Carlos') : '';
      itens.push({ em: a.em, c: 'l', h: `${esc(a.quem)} ${o}`, d: a.porque, x: nota ? `Nota: ${a.para.replace(/^nota:\s*/, '')}` : '', av });
    }
    itens.sort((a, b) => (a.em ? Date.parse(a.em) : 0) - (b.em ? Date.parse(b.em) : 0));
    const fim = t.estado === 'adiada' && t.volta ? `<p class="hist-fim">Volta ${esc(diaSemana(t.volta))}, ${esc(dataCurta(t.volta))}${t.nota ? ` · Nota: ${esc(t.nota)}` : ''}</p>` : '';
    h += `<section class="hist-dia"><h4>${esc(diaSemana(t.data))}, ${esc(dataCurta(t.data))}<span>${esc(t.pessoa)}</span></h4><ol class="linha">${itens.map(i => `<li class="hv-${i.c}">${i.em ? `<time>${hora(i.em)}</time>` : '<time></time>'}<div><b>${i.h}</b>${i.d ? `<span class="mot">${esc(i.d)}</span>` : ''}${i.x ? `<span>${esc(i.x)}</span>` : ''}${i.av ? `<span class="pd">${esc(i.av)}</span>` : ''}</div></li>`).join('')}</ol>${fim}</section>`;
  }
  return h;
}

// ---------- mudanças da equipe (prioridade e mensagem), com justificativa ----------
const NIVEIS = [['agora', 'Agora'], ['hoje', 'Ainda hoje'], ['semana', 'Pode esperar']];
const rotNivel = v => (NIVEIS.find(x => x[0] === v) || [, v || '—'])[1];
const VALOR_PROMESSA = /(r\$|\d+ ?mil|valor|pre[cç]o|desconto|parcel|promo|garant|prometo|gr[aá]tis|de gra[cç]a|cortesia|brinde|reembols|devolu)/i;
const ordN = v => ['agora', 'hoje', 'semana'].indexOf(v);
function regraAjuste(t) {
  if (mudCampo === 'nivel') return mudValor && ordN(mudValor) > ordN(t.nivel) ? 'Baixar a prioridade' : '';
  return mudValor.trim() && VALOR_PROMESSA.test(mudValor) ? 'A mensagem fala de valor ou promessa' : '';
}
const descAj = a => a.campo === 'pessoa' ? `mandada da ${esc(QUEM[a.de] || a.de)} para a ${esc(QUEM[a.para] || a.para)}` : a.campo === 'nivel' ? `prioridade: ${esc(rotNivel(a.de))} → ${esc(rotNivel(a.para))}` : a.campo === 'agenda' ? (a.para || '').startsWith('nota') ? 'nota criada' : `reagendada para ${esc(dataCurta(a.para.replace('reagendar:', '')))}` : 'mensagem reescrita';
function blocoAjustes(t0) {
  const t = { ...t0, aj: t0.aj.filter(a => a.campo !== 'pessoa') };  // a troca de lista aparece na linha "Veio da ..."
  if (!t.aj.length) return '';
  const ult = t.aj[t.aj.length - 1];
  const nao = [...t.aj].reverse().find(a => a.aval === 'nao');
  const aviso = nao && souDono() === false ? `<p class="warn">Carlos não concordou com ${descAj(nao)}${nao.aval_porque ? `: ${esc(nao.aval_porque)}` : '.'}</p>` : '';
  return `${aviso}<button type="button" class="aj-l" data-a="ver-aj">Mudado por ${esc(ult.quem)} às ${hora(ult.em)} · ver por quê <span aria-hidden="true">›</span></button>`;
}
// gaveta lateral (item 5, 10/12): a sugestão original e cada mudança com o porquê, por cima da lista
function ajustesDetalhe(t) {
  const orig = [];
  if (t.aj.some(a => a.campo === 'nivel')) orig.push(`<p><b>Prioridade sugerida:</b> ${esc(rotNivel(t.nivelSug))}</p>`);
  if (t.aj.some(a => a.campo === 'm') && t.mSug) orig.push(`<p><b>Mensagem sugerida:</b></p><div class="msg">${esc(t.mSug)}</div>`);
  const hist = t.aj.map(a => `<li><time>${hora(a.em)}</time><div><b>${esc(a.quem)}</b> · ${descAj(a)}<span class="mot">${esc(a.porque)}</span>${a.pendencia ? `<span class="pd">${a.aval === 'ok' ? 'Carlos concordou' : a.aval === 'nao' ? `Carlos não concordou${a.aval_porque ? `: ${esc(a.aval_porque)}` : ''}` : 'Carlos vai avaliar'}</span>` : ''}</div></li>`).join('');
  return `<ol class="linha gv-l">${hist}</ol>${orig.length ? `<div class="gv-o">${orig.join('')}</div>` : ''}`;
}
function formMudar(t) {
  const regra = regraAjuste(t);
  const ok = mudPorque.trim().length >= 5 && (mudCampo === 'nivel' ? mudValor && mudValor !== t.nivel : mudValor.trim() && mudValor.trim() !== (t.m || '').trim());
  const campos = [!t.atraso && ['nivel', 'Prioridade'], t.m && ['m', 'Mensagem']].filter(Boolean);
  let h = `<form class="mudarf"><label>O que mudar?</label><div class="rapidos">${campos.map(([c, l]) => `<button type="button" class="mq${mudCampo === c ? ' on' : ''}" data-mcampo="${c}">${l}</button>`).join('')}</div>`;
  if (mudCampo === 'nivel') h += `<label>Nova prioridade</label><div class="rapidos">${NIVEIS.map(([v, l]) => `<button type="button" class="mq${mudValor === v ? ' on' : ''}${t.nivel === v ? ' atual' : ''}" data-mnivel="${v}"${t.nivel === v ? ' disabled' : ''}>${l}${t.nivel === v ? ' (agora)' : ''}</button>`).join('')}</div>`;
  else h += `<label for="mudm">Nova mensagem</label><div class="campo"><textarea id="mudm" spellcheck="true" lang="pt-BR" autocapitalize="sentences" autocorrect="on" rows="6" maxlength="2000">${esc(mudValor)}</textarea>${MIC('mudm')}</div>`;
  h += `<label for="mudp">Por quê? (obrigatório)</label><div class="campo"><input id="mudp" spellcheck="true" lang="pt-BR" autocapitalize="sentences" autocorrect="on" maxlength="500" autocomplete="off" enterkeyhint="done" placeholder="Ex.: falar à tarde" value="${esc(mudPorque)}">${MIC('mudp')}</div>`;
  h += regra ? `<p class="pd-aviso">${esc(regra)}: o Carlos recebe para avaliar.</p>` : `<label class="pedir"><input type="checkbox" id="mudpedir"${mudPedir ? ' checked' : ''}> Pedir para o Carlos avaliar</label>`;
  h += `<p class="nota-f">Fica registrado quem mudou, a hora e o porquê. A sugestão original continua visível.</p><div class="acoes"><button class="copy" type="submit"${ok ? '' : ' disabled'}>Salvar mudança</button><button class="link" type="button" data-a="mudar-cancelar">Cancelar</button></div></form>`;
  return h;
}
function formDesfazer(t, p) {
  const ok = desPorque.trim().length >= 5;
  return `<form class="mudarf desfazerf"><label for="desp">Por que desfazer? (obrigatório)</label><div class="campo"><input id="desp" spellcheck="true" lang="pt-BR" autocapitalize="sentences" autocorrect="on" maxlength="300" autocomplete="off" enterkeyhint="done" placeholder="Ex.: marquei a paciente errada" value="${esc(desPorque)}">${MIC('desp')}</div><div class="rapidos">${MOTIVOS_DES.map(m => `<button type="button" class="mq${desPorque === m ? ' on' : ''}" data-dmot="${esc(m)}">${esc(m)}</button>`).join('')}</div><p class="nota-f">Volta para aberta${p.id !== D.eu.id ? ` na lista da ${esc(p.nome)}` : ''}. Fica registrado quem desfez, a hora e o porquê; a marcação de ${hora(t.raw.marcado_em)} continua no histórico.</p><div class="acoes"><button class="copy segurar" data-seg="sub" type="submit"${ok ? '' : ' disabled'}><span class="seg-f" aria-hidden="true"></span><span class="seg-n">Desfazer</span></button><button class="link" type="button" data-a="desfazer-cancelar">Cancelar</button></div></form>`;
}
async function desfazerItem(id) {
  const [t, p] = acharV(id); const raw = p?.tarefas.find(x => x.id === id);
  if (!t || !raw) return;
  const q = desPorque.trim(); if (q.length < 5) return;
  ocupado++;
  try { Object.assign(raw, await rpc('tarefas_desfazer', { p_chave: chave, p_id: id, p_porque: q })); }
  catch (e) {
    toast(e.negado ? 'Este link não vale mais.' : e.code === 'PGRST202' ? 'O Desfazer ainda não foi liberado no banco.' : /não está feita/.test(e.message) ? 'Este item já não está marcado como feito.' : 'Não salvou: confira a internet e toque de novo.');
    return;
  } finally { ocupado--; }
  desfazendo = null; desPorque = ''; abertos.add(id); redesenhar();
  toast(p.id !== D.eu.id ? `Desfeito. Voltou para a lista da ${p.nome}.` : 'Desfeito. Voltou para aberta.');
}
async function ajustar(id) {
  const [t, p] = acharV(id); const raw = p?.tarefas.find(x => x.id === id);
  if (!t || !raw) return;
  const valor = mudCampo === 'nivel' ? mudValor : mudValor.trim(), de = mudCampo === 'nivel' ? t.nivel : (t.m || '');
  const corpo = { p_chave: chave, p_id: id, p_campo: mudCampo, p_valor: valor, p_porque: mudPorque.trim(), p_de: de, p_pedir: mudPedir };
  const pend = !!regraAjuste(t) || mudPedir;
  ocupado++;
  try {
    const r = await rpc('tarefas_ajustar', corpo);
    Object.assign(raw, r);
    mudando = null; mudValor = ''; mudPorque = ''; mudPedir = false;
    redesenhar();
    toast(pend ? 'Mudança salva. O Carlos vai avaliar.' : 'Mudança salva. O Carlos vê o porquê.');
  } catch (e) {
    toast(e.negado ? 'Este link não vale mais.' : /nada mudou/.test(e.message) ? 'Nada mudou.' : 'Não salvou: confira a internet e toque de novo.');
  } finally { ocupado--; }
}
// ---------- mandar paciente para a outra pessoa da equipe (Carlos, 10/12) ----------
// A Renata manda para a Deise e a Deise para a Renata. Só tarefa aberta; o porquê é obrigatório. O cartão sai daqui e
// entra na lista de quem recebe, com quem mandou, a hora e o porquê; fica no histórico da paciente. Nada muda no Kommo
// nem na agenda do Faccia.
const EQUIPE = ['renata', 'deise', 'isis'];
const destinos = p => EQUIPE.filter(x => x !== p.id);
// ícone de troca entre listas, no traço dos outros ícones da página (1,8)
const TROCA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/></svg>';
// o Carlos também transfere, olhando a aba da Renata ou da Deise (antes só a dona via o botão)
const podeMandar = (t, p) => (podeMarcar(p) || souDono()) && ehEquipe(p) && t.estado === 'aberta';
// a tarefa aberta de hoje desta paciente, na lista de qualquer colega que esta tela mostra (para a ficha)
const tarefaDeHoje = (lead, n) => {
  for (const p of D?.pessoas || []) for (const t of p.tarefas) {
    if (t.estado !== 'aberta') continue;
    const v = vis(t, p);
    if (lead ? String(v.lead || '') === String(lead) : (!v.lead && v.n === n)) return [v, p];
  }
  return null;
};
function formMandar(t, p) {
  const ds = destinos(p), para = mandPara || ds[0];
  const ok = mandPorque.trim().length >= 5 && !!para;
  let h = '<form class="mudarf mandarf">';
  h += ds.length > 1 ? `<label>Para quem?</label><div class="rapidos">${ds.map(x => `<button type="button" class="mq${para === x ? ' on' : ''}" data-mpara="${x}">${esc(QUEM[x])}</button>`).join('')}</div>` : '';
  h += `<p class="nota-f">${esc(PAPEL_EQUIPE[para] || '')}</p>`;
  h += `<label for="mandp">Por quê? (obrigatório)</label><div class="campo"><input id="mandp" spellcheck="true" lang="pt-BR" autocapitalize="sentences" autocorrect="on" maxlength="500" autocomplete="off" enterkeyhint="done" placeholder="${para === 'deise' ? 'Ex.: já é paciente da casa' : 'Ex.: é lead novo, nunca veio'}" value="${esc(mandPorque)}">${MIC('mandp')}</div>`;
  h += `<div class="rapidos">${(MOTIVOS_MANDAR[para] || []).map(m => `<button type="button" class="mq${mandPorque === m ? ' on' : ''}" data-mandmot="${esc(m)}">${esc(m)}</button>`).join('')}</div>`;
  h += `<p class="nota-f">Sai da ${p.id === D.eu.id ? 'sua lista' : 'lista da ' + esc(QUEM[p.id] || p.nome)} e aparece na da ${esc(QUEM[para])}, com o seu nome, a hora e o porquê. Fica no histórico da paciente. ${t.lead ? 'A responsável no Kommo também muda; a agenda do Faccia, não.' : 'A agenda do Faccia e o Kommo não mudam.'}</p>`;
  return h + `<div class="acoes"><button class="copy segurar" data-seg="sub" type="submit"${ok ? '' : ' disabled'}><span class="seg-f" aria-hidden="true"></span><span class="seg-n">Transferir para a ${esc(QUEM[para])}</span></button><button class="link" type="button" data-a="mandar-cancelar">Cancelar</button></div></form>`;
}
async function mandarItem(id) {
  const [t, p] = acharV(id); const raw = p?.tarefas.find(x => x.id === id);
  if (!t || !raw) return;
  const para = mandPara || destinos(p)[0], q = mandPorque.trim();
  if (!para || q.length < 5) return;
  let r;
  ocupado++;
  try { r = await rpc('tarefas_mandar', { p_chave: chave, p_id: id, p_para: para, p_porque: q }); }
  catch (e) {
    toast(e.negado ? 'Este link não vale mais.' : e.code === 'PGRST202' ? 'A transferência ainda não foi liberada no banco.' : /aberta/.test(e.message) ? 'Só dá para transferir o que ainda está aberto.' : /lista dela/.test(e.message) ? `Já está na lista da ${QUEM[para]}.` : 'Não transferiu: confira a internet e toque de novo.');
    render();  // o botão volta a aceitar o segurar
    return;
  } finally { ocupado--; }
  // sai da lista de quem mandou; o Carlos vê a tarefa na lista de quem recebeu
  p.tarefas = p.tarefas.filter(x => x.id !== id);
  const dest = D.pessoas.find(x => x.id === para);
  if (dest && r) dest.tarefas.push(r);
  D.mandadas = [{ id: 0, tarefa: id, n: t.n, lead: t.lead || null, de: p.id, para, agora_com: para, estado: 'aberta', porque: q, em: new Date().toISOString(), quem: D.eu.nome }, ...(D.mandadas || [])];
  mandando = null; mandPara = null; mandPorque = ''; abertos.delete(id);
  redesenhar();
  toast(`Transferida para a ${QUEM[para]}. Ela vê quem transferiu e o porquê.`);
  responsavelNoKommo(t.lead, para);
}
// o que esta pessoa mandou hoje (saiu da lista dela): para onde foi e se já foi feito
function blocoMandadas(p) {
  const it = (D.mandadas || []).filter(x => x.de === p.id);
  if (!it.length) return '';
  const st = x => x.agora_com !== x.para ? (x.agora_com === D.eu.id ? 'voltou para você' : `voltou para a ${esc(QUEM[x.agora_com] || x.agora_com)}`) : x.estado === 'feita' ? `a ${esc(QUEM[x.para])} já fez` : x.estado === 'adiada' ? `a ${esc(QUEM[x.para])} adiou` : `com a ${esc(QUEM[x.para])}`;
  return `<details class="mais mandadas" data-det="mandadas"${abertos.has('mandadas') ? ' open' : ''}><summary><span><b>Transferidas hoje</b><small>${it.length} · ${it.length === 1 ? 'saiu' : 'saíram'} da ${p.id === D.eu.id ? 'sua lista' : 'lista da ' + esc(p.nome)}</small></span><span class="chev">›</span></summary><div class="mais-c"><ul class="avd">${it.map(x => `<li><time>${hora(x.em)}</time> <b>${x.lead ? nomeK(x.n || '', x.lead) : nomeK(x.n || '')}</b> · ${st(x)}${x.quem && x.quem !== QUEM[x.de] ? ` · transferida por ${esc(x.quem)}` : ''}<span class="mot">${esc(x.porque || '')}</span></li>`).join('')}</ul></div></details>`;
}

// ---------- fila do Carlos (item 3, 10/12): tudo que pede a avaliação dele, num lugar só ----------
// Entra aqui o que a equipe marcou como pendência: prioridade que baixou, mensagem com valor ou promessa,
// pedido de avaliação, reagendamento e nota. Concordo / Não concordo; o "não concordo" pede o porquê, que ela vê no cartão.
let reprovando = null, reprPorque = '';
const MOTIVOS_NAO = ['Não fale de valor por mensagem', 'Mantenha a prioridade', 'Retome antes dessa data', 'Vamos conversar'];
const REGRA_MODO = ['reagendar', 'nota'];
const TIPO_FILA = a => a.campo === 'nivel' ? 'Prioridade' : a.campo === 'm' ? 'Mensagem' : (a.para || '').startsWith('nota') ? 'Nota' : 'Reagendamento';
function corpoFila(a) {
  if (a.campo === 'nivel') return `<p class="fx"><span class="de">${esc(rotNivel(a.de))}</span> → <b>${esc(rotNivel(a.para))}</b></p>`;
  if (a.campo === 'm') return `<details class="ajs" open><summary>Antes e depois</summary><p><b>Sugerida:</b></p><div class="msg">${esc(a.de || '')}</div><p><b>Nova:</b></p><div class="msg">${esc(a.para)}</div></details>`;
  if ((a.para || '').startsWith('nota')) return `<div class="msg">${esc((a.nota || a.para.replace(/^nota:\s*/, '')) || '—')}</div>${a.volta ? `<p class="fx">Volta ${esc(diaSemana(a.volta))}, ${esc(dataCurta(a.volta))}</p>` : ''}`;
  const v = (a.para || '').replace('reagendar:', '') || a.volta;
  return v ? `<p class="fx">Volta <b>${esc(diaSemana(v))}, ${esc(dataCurta(v))}</b>${D?.data ? ` <span class="de">(daqui a ${difDias(v, D.data)} dia${difDias(v, D.data) === 1 ? '' : 's'})</span>` : ''}</p>` : '';
}
function itemFila(a) {
  const quando = `${a.data !== D.data ? `${esc(dataCurta(a.data))}, ` : ''}${hora(a.em)}`;
  const nao = reprovando === a.id;
  const ok = reprPorque.trim().length >= 5;
  return `<div class="av" data-aj="${a.id}"><div><span class="tp">${TIPO_FILA(a)}${a.regra && !REGRA_MODO.includes(a.regra) ? ` · ${esc(a.regra)}` : ''}</span><b>${a.lead ? nomeK(a.n || '', a.lead) : esc(a.n || '')}</b><span>${esc(a.quem)}, ${quando}${a.x ? ` · ${esc(a.x)}` : ''}</span>${corpoFila(a)}<span class="mot">Por quê: ${esc(a.porque)}</span></div>${nao
    ? `<form class="mudarf naof"><label for="naop">Por que não? (ela vai ver no cartão)</label><div class="campo"><input id="naop" spellcheck="true" lang="pt-BR" autocapitalize="sentences" autocorrect="on" maxlength="500" autocomplete="off" enterkeyhint="done" placeholder="Ex.: chame para avaliação" value="${esc(reprPorque)}">${MIC('naop')}</div><div class="rapidos">${MOTIVOS_NAO.map(m => `<button type="button" class="mq${reprPorque === m ? ' on' : ''}" data-nmot="${esc(m)}">${esc(m)}</button>`).join('')}</div><div class="acoes"><button class="copy segurar" data-seg="sub" type="submit"${ok ? '' : ' disabled'}><span class="seg-f" aria-hidden="true"></span><span class="seg-n">Não concordo</span></button><button class="link" type="button" data-a="nao-cancelar">Cancelar</button></div></form>`
    : `<div class="acoes"><button class="link grn" data-aval="ok">Concordo</button><button class="link" data-aval="nao">Não concordo</button></div>`}</div>`;
}
function filaCarlos() {
  const l = D.avaliar || [], feitas = D.avaliadas || [];
  let h = `<section class="emalerta avaliar" id="avaliar"><h2>Para você avaliar<span class="cont">${l.length || 'nada'}</span></h2>`;
  h += l.length ? `<p>Mudanças, notas, valores e reagendamentos que a equipe deixou para você. Do mais antigo para o mais novo.</p>${l.map(itemFila).join('')}` : '<p class="vazio-p">Nada esperando a sua avaliação 🌷</p>';
  h += '</section>';
  if (feitas.length) h += `<details class="mais" data-det="avaliadas"${abertos.has('avaliadas') ? ' open' : ''}><summary><span><b>Avaliadas nas últimas horas</b><small>${feitas.length}</small></span><span class="chev">›</span></summary><div class="mais-c"><ul class="avd">${feitas.map(a => `<li><b>${esc(a.n || '')}</b> · ${esc(a.quem)} · ${TIPO_FILA(a).toLowerCase()}<span class="${a.aval === 'ok' ? 'g' : 'r'}">${a.aval === 'ok' ? 'Você concordou' : 'Você não concordou'}${a.aval_em ? `, ${hora(a.aval_em)}` : ''}${a.aval_porque ? `: ${esc(a.aval_porque)}` : ''}</span></li>`).join('')}</ul></div></details>`;
  return h;
}
// chamada curta na aba Equipe quando há fila
function chamadaFila() {
  const n = (D.avaliar || []).length;
  return n ? `<button type="button" class="al al-lil fila-ch" data-vista-c="avaliar"><i></i><div><b>${n} ${n > 1 ? 'itens esperam' : 'item espera'} a sua avaliação</b><span>Toque para ver a fila.</span></div></button>` : '';
}
async function avaliar(id, aval, porque) {
  const corpo = { p_chave: chave, p_ajuste: id, p_aval: aval, ...(porque ? { p_porque: porque } : {}) };
  let r;
  try { r = await rpc('tarefas_avaliar', corpo); }
  catch (e) {
    // banco ainda sem o "porquê" (migração do item 3 não aplicada): salva a avaliação sem ele
    if (e.code === 'PGRST202' && porque) { try { delete corpo.p_porque; r = await rpc('tarefas_avaliar', corpo); toast('Avaliação salva. O porquê fica guardado quando o banco for atualizado.'); } catch (x) { toast('Não salvou: confira a internet e toque de novo.'); return; } }
    else { toast(/porquê/.test(e.message) ? 'Diga o porquê.' : 'Não salvou: confira a internet e toque de novo.'); return; }
  }
  const item = (D.avaliar || []).find(a => a.id === id);
  D.avaliar = (D.avaliar || []).filter(a => a.id !== id);
  if (item) D.avaliadas = [{ ...item, aval, aval_porque: r?.aval_porque ?? porque ?? null, aval_em: r?.aval_em || new Date().toISOString() }, ...(D.avaliadas || [])];
  for (const p of D.pessoas) for (const t of p.tarefas) for (const a of t.ajustes || []) if (a.id === id) Object.assign(a, { aval, aval_porque: porque || null });
  reprovando = null; reprPorque = '';
  redesenhar(); toast(aval === 'ok' ? 'Anotado: você concordou.' : 'Anotado: você não concordou. Ela vê o porquê no cartão.');
}

// ---------- cartão de tarefa (mesmo desenho do plano original) ----------
function tarefa(t, c, p) {
  const feita = t.estado === 'feita', adiada = t.estado === 'adiada', marca = podeMarcar(p), desfaz = feita && (marca || souDono());
  const cls = ['task', feita && 'done', adiada && 'adiada', abertos.has(t.id) && 'open'].filter(Boolean).join(' ');
  let selo = '';
  // feito sozinho (v41): quando o Kommo marcou, todo mundo vê "pelo Kommo" ao lado da hora em que a mensagem saiu
  const pk = t.raw.marcado_por === KOMMO_POR;
  const quem = pk ? ' · pelo Kommo' : souDono() && !marca && t.raw.marcado_por ? ` · ${esc(t.raw.marcado_por)}` : '';
  if (feita) selo = `<span class="hora${pk ? ' pk' : ''}"${pk ? ' title="A mensagem saiu no Kommo e o cartão ficou feito sozinho."' : ''}>✓ ${hora(t.raw.marcado_em)}${quem}</span>`;
  else if (adiada) selo = `<span class="hora am">volta ${esc(rotVolta(t.raw.volta, D.data))}</span>`;
  else if (t.combinado) selo = `<span class="prazo">combinado para hoje</span>`;
  else if (t.atraso) selo = `<span class="atr${t.atraso > 1 ? ' forte' : ''}">${quando(t.atraso)}</span>`;
  else if (t.h) selo = `<span class="prazo">${esc(t.h)}</span>`;
  const extra = (adiada && t.raw.motivo ? `<span class="mot">${esc(t.raw.motivo)}</span>` : '') + (adiada && t.raw.nota ? `<span class="mot">Nota: ${esc(t.raw.nota)}</span>` : '') + (t.atraso && t.motivo_ontem ? `<span class="mot">Ontem: ${esc(t.motivo_ontem)}</span>` : '') + (t.combinado && t.motivo_ontem ? `<span class="mot">${t.volta_de ? `Combinado em ${esc(dataCurta(t.volta_de))}` : 'Adiada antes'}: ${esc(t.motivo_ontem)}</span>` : '') + (t.combinado && t.nota_ontem ? `<span class="mot">Nota: ${esc(t.nota_ontem)}</span>` : '') + (t.recebida ? `<span class="mot mand">Veio da ${esc(QUEM[t.recebida.de] || t.recebida.de)}${t.recebida.quem === 'Kommo' ? '' : t.recebida.quem !== (QUEM[t.recebida.de] || '') ? ` (transferida por ${esc(t.recebida.quem)})` : ''}, ${t.recebida.em && dia(t.recebida.em) !== D.data ? esc(dataCurta(dia(t.recebida.em))) + ' ' : ''}${hora(t.recebida.em)}: ${esc(t.recebida.porque)}</span>` : '') + (!feita && t.raw.desfeito ? `<span class="mot">Desfeito por ${esc(t.raw.desfeito.quem)}, ${hora(t.raw.desfeito.em)}: ${esc(t.raw.desfeito.porque)}</span>` : '');
  let b = '';
  const chips = [...(t.tags || []).map(([a, k]) => `<span class="tag c-${esc(k)}">${esc(a)}</span>`)];
  const nl = notaLead(t), nc = nl ? null : notaCasa(t);
  if (nl) { chips.unshift(`<span class="tag c-${nl.origem[2]}">${esc(nl.origem[0])}</span>`); if (t.nota.casa && t.nota.bairro && !chips.some(c => c.includes('🏠'))) chips.push(`<span class="tag c-grn">🏠 Prioridade · ${esc(t.nota.bairro)}</span>`); }
  if (t.ct) { const tp = TIPO_CASA[t.ct]; chips.unshift(`<span class="tag c-${tp[1]}">${tp[0]}</span>`); if (t.casa?.casa_bairro && t.casa.bairro && !chips.some(c => c.includes('🏠'))) chips.push(`<span class="tag c-grn">🏠 Prioridade · ${esc(t.casa.bairro)}</span>`); }
  // Tipo e nível (22/12): da casa (com VIP ou Queen, quando houver); origem só se não for da casa
  if (t.tp && window.TipoPaciente) { if (t.tp.nivel) chips.unshift(`<span class="tag c-amb">${iconeTipo(t.tp.nivel)}${esc(window.TipoPaciente.ICONES[t.tp.nivel].rotulo)}</span>`); if (t.tp.tipo === 'casa') chips.unshift(`<span class="tag c-grn">${iconeTipo('casa')}Da casa</span>`); else if (t.tp.tipo) chips.push(`<span class="tag c-lil">${iconeTipo(t.tp.tipo)}${esc(window.TipoPaciente.ICONES[t.tp.tipo].rotulo)}</span>`); }
  if (t.tema && !t.atraso) chips.unshift(`<span class="tag c-brn">${esc(t.tema)}</span>`);
  b += chips.length ? `<div class="tags">${chips.join('')}</div>` : '';
  b += blocoNota(t);
  b += linhaCasa(t);
  b += t.s ? `<p class="said">${esc(t.s)}</p>` : '';
  b += t.i ? `<p class="note">${esc(t.i)}</p>` : '';
  if (t.m) b += `<div class="msg" data-txt>${esc(t.m)}</div>`;
  b += blocoAjustes(t);
  // item 3 (10/12): Copiar mensagem, Abrir no Kommo e Feito ficam sempre à vista, fora do cartão aberto
  const qa = [];
  if (!feita) {
    // 25/12 (Carlos): com conversa no Kommo, um toque copia a mensagem e abre a conversa
    if (t.lead || ehPaciente(t.n)) {
      const href = esc(hrefKommo(t.lead, t.n));
      qa.push(t.m ? `<a class="q-copy kommo-abrir" href="${href}" target="_blank" rel="noopener" data-cop="ficha" data-ideia="ia">Copiar e abrir no Kommo</a>` : `<a class="kommo-abrir" href="${href}" target="_blank" rel="noopener">Abrir no Kommo</a>`);
    } else if (t.m) qa.push('<button class="q-copy" data-a="copiar">Copiar mensagem</button>');
    if (marca) qa.push('<button class="q-feito" data-a="marcar">Feito</button>');
    // transferir paciente fica à vista no cartão, junto de Feito (Carlos, 10/12: "não vejo esse botão")
    // 11/12 (Carlos: "estão gigantes"): discreto, no canto direito da linha; ícone de troca e só o nome de quem recebe.
    // O texto completo fica no aria-label e no title; o formulário que abre continua dizendo "Transferir para a …".
    if (podeMandar(t, p) && mandando !== t.id) {
      const ds = destinos(p), rot = ds.length === 1 ? `Transferir para a ${QUEM[ds[0]]}` : 'Transferir';
      qa.push(`<button class="q-transf" data-a="mandar" aria-label="${esc(rot)}" title="${esc(rot)}">${TROCA}<span>${ds.length === 1 ? esc(QUEM[ds[0]]) : 'Transferir'}</span></button>`);
    }
  }
  const bts = [];
  if (marca && !feita) bts.push('<button class="link ia-t" data-a="ia-t">Perguntar à IA</button>');
  if (marca && !feita && !adiada) bts.push('<button class="link" data-a="adiar">Adiar</button>');
  if (marca && !feita && (!t.atraso || t.m)) bts.push('<button class="link" data-a="mudar">Mudar</button>');
  if (marca && adiada) bts.push('<button class="link" data-a="hoje">Voltar para hoje</button>');
  if (desfaz) bts.push('<button class="link" data-a="desfazer">Desfazer</button>');
  if (bts.length) b += `<div class="acoes">${bts.join('')}</div>`;
  if (t.se) b += `<ul class="if">${t.se.map(([q, a]) => `<li><b>Se disser:</b> ${esc(q)}<br><span data-txt>${esc(a)}</span> <button class="mini" data-a="copiar-se">Copiar</button></li>`).join('')}</ul>`;
  if (!feita) b += blocoObjecao(t);
  b += t.nt ? `<p class="note">➜ ${esc(t.nt)}</p>` : '';
  b += t.w ? `<p class="warn">⚠ ${esc(t.w)}</p>` : '';
  return `<div class="${cls}${adiando === t.id || mudando === t.id || desfazendo === t.id || vendoAj === t.id || mandando === t.id ? ' na-gaveta' : ''}" data-id="${t.id}"><div class="row"><button class="ck" data-a="marcar"${marca || desfaz ? '' : ' disabled'} aria-label="${feita ? 'Desmarcar' : 'Marcar como feito'}: ${esc(t.n)}"><i></i></button><div><div class="nm"><span class="dot d-${c}"></span>${nomeK(t.n, t.lead)}${selo}</div><div class="ctx">${t.lead ? `<a class="lead" href="https://kfclnc979.kommo.com/leads/detail/${encodeURIComponent(t.lead)}" target="_blank" rel="noopener">#${esc(t.lead)}</a>` : ''}${nl || nc ? `<span class="nota-x c-${(nl || nc).faixa}">${(nl || nc).total}</span>` : ''}${esc(t.x)}${extra}</div></div><div class="chev">›</div></div>${qa.length ? `<div class="qa">${qa.join('')}</div>` : ''}${b ? `<div class="body">${b}</div>` : ''}</div>`;
}

// ---------- adiar, reagendar ou criar nota (itens 2 e 5): a data escolhida no calendário traz a tarefa de volta ----------
// No dia escolhido ela entra em "Agora" como combinada para hoje (com o porquê e a nota) e chega um aviso no celular às 9h.
function formAdiar(t, p) {
  const v = dataVolta || diaVolta(D.data, voltaEm), n = difDias(v, D.data);
  const casa = CASA.includes(p?.id), mots = casa ? MOTIVOS_CASA : MOTIVOS;
  const rot = { adiar: 'Adiar', reagendar: 'Reagendar', nota: 'Criar nota' }[modoAdiar];
  const ok = motivo.trim().length >= 3 && (modoAdiar !== 'nota' || notaAdiar.trim().length >= 3);
  let h = `<form class="adiar"><label>O que fazer?</label><div class="rapidos">${[['adiar', 'Só adiar'], ['reagendar', 'Reagendar'], ['nota', 'Criar nota']].map(([m, l]) => `<button type="button" class="mq${modoAdiar === m ? ' on' : ''}" data-modo="${m}">${l}</button>`).join('')}</div>`;
  h += `<label>Volta quando?</label><div class="rapidos">${VOLTAS.map(([d, l]) => `<button type="button" class="mq${!dataVolta && voltaEm === d ? ' on' : ''}" data-volta="${d}">${l}</button>`).join('')}</div>`;
  h += `<label for="dtv" class="sub-lb">ou escolha no calendário (até 60 dias)</label><div class="campo cal${dataVolta ? ' on' : ''}"><input type="date" id="dtv" min="${diaVolta(D.data, 1)}" max="${diaVolta(D.data, 60)}" value="${esc(dataVolta || '')}"></div>`;
  h += `<p class="volta-em">Volta <b>${esc(diaSemana(v))}, ${esc(dataCurta(v))}</b>${n > 1 ? ` (daqui a ${n} dias)` : ' (amanhã)'}. Nesse dia aparece em Agora, com o porquê${modoAdiar === 'nota' ? ' e a nota' : ''}, e chega um aviso no celular.</p>`;
  // Deise: vê a agenda do Faccia do dia escolhido e pode deixar um horário para sugerir à paciente. A página não mexe na agenda.
  if (casa && modoAdiar !== 'adiar') {
    h += agendaDia(v);
    if (t.ct === 'resgate') h += `<p class="nota-f">Resgate: na primeira mensagem, sem sugerir horário nem preço.</p>`;
    else h += `<label for="sug">Horário para sugerir à paciente (opcional)</label><div class="campo"><input id="sug" spellcheck="true" lang="pt-BR" autocapitalize="sentences" autocorrect="on" maxlength="60" autocomplete="off" enterkeyhint="done" placeholder="Ex.: qui 14h ou sex de manhã" value="${esc(sugAdiar)}">${MIC('sug')}</div><p class="nota-f">É só uma sugestão: volta junto com a tarefa. Marcar ou mudar a agenda continua no Faccia.</p>`;
  }
  if (modoAdiar === 'nota') h += `<label for="nota">Nota para o retorno</label><div class="campo"><textarea id="nota" spellcheck="true" lang="pt-BR" autocapitalize="sentences" autocorrect="on" rows="3" maxlength="500" placeholder="O que lembrar na hora de retornar">${esc(notaAdiar)}</textarea>${MIC('nota')}</div>`;
  if (modoAdiar !== 'adiar') h += `<label>Gerar pendência para o Carlos?</label><div class="rapidos"><button type="button" class="mq${pendAdiar ? ' on' : ''}" data-pend="1">Sim, para ele avaliar</button><button type="button" class="mq${!pendAdiar ? ' on' : ''}" data-pend="0">Não</button></div>`;
  h += `<label for="mot">Por quê? (obrigatório)</label><div class="campo"><input id="mot" spellcheck="true" lang="pt-BR" autocapitalize="sentences" autocorrect="on" maxlength="200" autocomplete="off" enterkeyhint="done" placeholder="${casa ? 'Ex.: falar depois do almoço' : 'Ex.: pediu para falar amanhã'}" value="${esc(motivo)}">${MIC('mot')}</div><div class="rapidos">${mots.map(m => `<button type="button" class="mq${motivo === m ? ' on' : ''}" data-mot="${esc(m)}">${esc(m)}</button>`).join('')}</div>`;
  return h + `<div class="acoes"><button class="copy" type="submit"${ok ? '' : ' disabled'}>${rot}</button><button class="link" type="button" data-a="cancelar">Cancelar</button></div></form>`;
}
// combinadas para os próximos dias (adiadas, reagendadas e notas que ainda vão voltar)
function voltamDe(p) { return (D.voltam || []).filter(x => ehDono(p) || x.pessoa === p.id); }
function blocoVoltam(lista, comDono) {
  if (!lista.length) return '';
  const it = [...lista].sort((a, b) => a.volta.localeCompare(b.volta));
  return `<details class="mais voltam" data-det="voltam"${abertos.has('voltam') ? ' open' : ''}><summary><span><b>Combinadas para os próximos dias</b><small>${it.length} · ${it.length === 1 ? "volta sozinha" : "voltam sozinhas"} no dia marcado</small></span><span class="chev">›</span></summary><div class="mais-c"><ul class="avd">${it.map(x => `<li><time>${esc(diaSemana(x.volta))}, ${esc(dataCurta(x.volta))}</time> <b>${x.lead ? nomeK(x.n || '', x.lead) : esc(x.n || '')}</b>${comDono ? ` · ${esc(QUEM[x.pessoa] || x.pessoa)}` : ''}<span class="mot">${esc(x.motivo || '')}</span>${x.nota ? `<span>Nota: ${esc(x.nota)}</span>` : ''}</li>`).join('')}</ul></div></details>`;
}

// ---------- resumo do topo (item 4, 10/12): uma frase no lugar do anel e dos contadores ----------
// Ex.: "2 atrasadas, 6 esperando resposta e 12 para fazer. 4 feitas, 1 adiada." Cada número leva à sua seção.
const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
// lista de nomes em bom português: "Ana", "Ana e Bia", "Ana, Bia e Carla", "Ana, Bia, Carla e mais 2"
function listaNomes(ns, max = 3) {
  const a = ns.slice(0, max), resto = ns.length - a.length;
  if (resto > 0) return `${a.join(', ')} e mais ${resto}`;
  return a.length > 1 ? `${a.slice(0, -1).join(', ')} e ${a[a.length - 1]}` : (a[0] || '');
}
function resumoTopo(p) {
  const ts = lista(p);
  if (!ts.length) return '';
  const fim = diaEncerrado();
  const abertas = ts.filter(aberta);
  const at = abertas.filter(t => t.atraso).length;
  const fz = abertas.filter(t => !t.atraso && (t.obrig || t.nivel !== 'semana'));
  const pe = abertas.filter(t => !t.atraso && !t.obrig && t.nivel === 'semana').length;
  const esp = ehDono(p) ? 0 : esperandoDe(p).length;
  const fe = ts.filter(t => t.estado === 'feita').length, ad = ts.filter(t => t.estado === 'adiada').length;
  const ir = fz.some(t => t.obrig) ? 'encerrar' : fz.some(t => t.rec) ? 'recebidas' : fz.some(t => t.nivel === 'agora') ? 'agora' : 'hoje';
  const n = (txt, vai, cls) => `<button type="button" class="rs-n${cls ? ' ' + cls : ''}" data-vai="${vai}">${txt}</button>`;
  const partes = [];
  if (at) partes.push(n(pl(at, 'atrasada', 'atrasadas'), 'atrasadas', 'r'));
  if (esp) partes.push(n(`${esp} esperando resposta`, 'responder', 'r'));
  if (fz.length) partes.push(n(fim ? pl(fz.length, 'esquecida', 'esquecidas') : `${fz.length} para fazer`, ir, fim ? 'r' : ''));
  const kh = ehDono(p) ? 0 : kommoHoje(p).length;
  if (kh) partes.push(`<button type="button" class="rs-n" data-pv-ir="hoje">${kh} do Kommo vence${kh > 1 ? 'm' : ''} hoje</button>`);
  if (pe) partes.push(n(`${pe} pode${pe > 1 ? 'm' : ''} esperar`, 'semana'));
  const lista1 = partes.length > 1 ? `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}` : partes[0];
  const feito = [fe && pl(fe, 'feita', 'feitas'), ad && pl(ad, 'adiada', 'adiadas')].filter(Boolean).join(' e ');
  // "Tudo resolvido" só depois de conferir o Kommo (regra de 10/12)
  // sem plano gravado para hoje (equipe), não há o que resolver: não dizer "Tudo resolvido" (Isis, 17/12)
  const frase1 = lista1 ? `${lista1}.` : !semPlano(p) && (ehDono(p) || kommoLido()) ? '<span class="g">Tudo resolvido.</span>' : semPlano(p) ? '<span class="g">O plano de hoje ainda não chegou.</span>' : '<span class="g">Plano feito. Conferindo o Kommo…</span>';
  return `<p class="rtopo">${frase1}${feito ? ` <span class="rs-f">${feito}.</span>` : ''}</p>`;
}

// ---------- modo foco (item 1, 10/12): uma tarefa por vez, com "Próxima" e volta à lista ----------
// A fila é tirada na hora de entrar (mesma ordem da lista: atrasadas > agora > ainda hoje > antes de encerrar > pode esperar)
// e não se mexe enquanto ela anda; o que for feito fica verde no lugar. Feito ou adiado passa para a próxima sozinho.
let foco = null;  // { p: id da pessoa, ids: [...], i }
function filaFoco(p) {
  const ts = lista(p), ids = [];
  for (const g of GRUPOS.filter(g => g.id !== 'semana')) for (const t of doGrupo(ts, g)) if (aberta(t)) ids.push(t.id);
  for (const t of ts) if (t.obrig && aberta(t)) ids.push(t.id);
  for (const t of doGrupo(ts, grupoId('semana'))) if (aberta(t)) ids.push(t.id);
  return ids;
}
function entrarFoco(p, id) {
  const ids = filaFoco(p);
  if (!ids.length) return;
  foco = { p: p.id, ids, i: Math.max(0, ids.indexOf(id)) };
  abertos.add(ids[foco.i]); render(); rolar(0);
}
function andarFoco(d) {
  if (!foco) return;
  foco.i = Math.max(0, Math.min(foco.ids.length, foco.i + d));
  if (foco.ids[foco.i]) abertos.add(foco.ids[foco.i]);
  render(); rolar(0);
}
function sairFoco() {
  const id = foco?.ids[Math.min(foco.i, foco.ids.length - 1)];
  foco = null; render();
  const el = id && document.querySelector(`.task[data-id="${id}"]`);
  if (el) el.scrollIntoView({ block: 'center' }); else rolar(0);
}
// depois de Feito ou Adiar no modo foco, a próxima aparece sozinha (dá tempo de ver o verde)
function seguirFoco(id) {
  if (!foco || foco.ids[foco.i] !== id) return;
  setTimeout(() => { if (foco && foco.ids[foco.i] === id && !formAberto()) andarFoco(1); }, 700);
}
const corFoco = t => t.atraso || t.obrig || t.nivel === 'agora' ? 'red' : t.nivel === 'semana' ? 'grn' : 'amb';
function telaFoco(p) {
  const { ids, i } = foco, tot = ids.length;
  const topo = `<div class="foco-top"><button type="button" class="foco-sair" data-a="foco-sair"><span aria-hidden="true">‹</span> Lista</button><span class="foco-n">${i < tot ? `${i + 1} de ${tot}` : `${tot} de ${tot}`}</span></div><div class="foco-bar" aria-hidden="true"><i style="width:${Math.round(Math.min(i + 1, tot) / tot * 100)}%"></i></div>`;
  if (i >= tot) {
    const ab = ids.map(id => acharV(id)[0]).filter(t => t && aberta(t)).length;
    return `<div class="foco">${topo}<article class="hero ${ab ? '' : 'feito'} foco-fim"><span class="hero-k">Fim da lista</span><h3>${ab ? `Passou por todas. ${pl(ab, 'ficou aberta', 'ficaram abertas')}.` : 'Passou por todas e resolveu tudo.'}</h3><p class="hero-x">${ab ? 'Volte à lista para ver o que falta.' : `Obrigado, ${esc(p.nome)} 🌷`}</p><div class="hero-a"><button class="copy" data-a="foco-sair">Voltar à lista</button>${i ? '<button class="ghost" data-a="foco-ant">Anterior</button>' : ''}</div></article></div>`;
  }
  const [t] = acharV(ids[i]);
  if (!t) { foco.ids.splice(i, 1); return foco.ids.length ? telaFoco(p) : (foco = null, telaEquipe(p)); }
  const ult = i === tot - 1;
  return `<div class="foco">${topo}<div class="foco-c">${tarefa(t, corFoco(t), p)}</div><div class="foco-nav"><button type="button" class="ghost" data-a="foco-ant"${i ? '' : ' disabled'}>Anterior</button><button type="button" class="copy" data-a="foco-prox">${ult ? 'Terminar' : 'Próxima'} <span aria-hidden="true">›</span></button></div></div>`;
}

// ---------- foco: a próxima coisa a fazer ----------
function proxima(p) {
  const ts = lista(p);
  for (const g of GRUPOS.filter(g => g.id !== 'semana')) { const t = doGrupo(ts, g).find(aberta); if (t) return [t, g]; }
  const o = ts.find(t => t.obrig && aberta(t)); if (o) return [o, { id: 'encerrar', c: 'red' }];
  return null;
}
function heroi(p) {
  const cf = CONFIRMA.includes(p.id) && !atrasadas(p).length ? aConfirmar() : [];
  if (cf.length) { const a = cf[0]; return `<article class="hero urg" data-hero="0"><span class="hero-k">Próxima · confirmar ${esc(quandoAg(a))}</span><h3>${esc(a.p)}</h3><p class="hero-x">${esc(a.tipo)} ainda sem confirmação no Faccia.</p><p class="hero-m">${esc(msgConfirma(a))}</p><div class="hero-a"><div class="bandeja">${ehPaciente(a.p) ? `<a class="copy kommo-abrir" href="${esc(hrefKommo(null, a.p))}" target="_blank" rel="noopener" data-cop="confirmar" data-ideia="modelo">Copiar e abrir no Kommo</a>` : `<button class="copy" data-a="copiar-hero">Copiar mensagem</button>`}</div><button class="link" data-vai="confirmar">Ver todas</button>${filaFoco(p).length ? '<button class="link" data-a="foco-entrar">Uma por vez <span aria-hidden="true">›</span></button>' : ''}</div></article>`; }
  const pr = proxima(p);
  // plano feito, mas o Kommo mostra paciente esperando resposta: o dia não acabou (Carlos, 10/12)
  const esp = !pr ? esperandoDe(p) : [], kh = !pr ? kommoHoje(p) : [];
  if (!pr && !esp.length && kh.length) return `<article class="hero"><span class="hero-k">Plano feito · falta o Kommo de hoje</span><h3>${kh.length} ${kh.length > 1 ? 'tarefas do Kommo vencem' : 'tarefa do Kommo vence'} hoje</h3><p class="hero-x">${esc(listaNomes(kh.map(t => t.lead?.nome || t.texto).filter(Boolean)))}.</p><div class="hero-a"><button class="copy" data-pv-ir="hoje">Ver no Panorama</button></div></article>`;
  if (!pr && esp.length) return `<article class="hero urg"><span class="hero-k">Plano feito · falta responder</span><h3>${esp.length} ${esp.length > 1 ? 'pacientes esperam' : 'paciente espera'} resposta</h3><p class="hero-x">${esc(listaNomes(esp.map(x => x.nome).filter(Boolean)))}. ${esp.length > 1 ? 'Escreveram e ainda não tiveram' : 'Escreveu e ainda não teve'} resposta no Kommo.</p><div class="hero-a"><button class="copy" data-vai="responder">${esp.length > 1 ? 'Ver quem são' : 'Ver quem é'}</button></div></article>`;
  if (!pr && !kommoLido()) return `<article class="hero"><span class="hero-k">Plano feito</span><h3>${F ? 'Não consegui conferir o Kommo agora.' : 'Conferindo o Kommo…'}</h3><p class="hero-x">${F ? 'Tento de novo em instantes. Veja no Kommo se alguém escreveu.' : 'Já mostro se alguém escreveu e espera resposta.'}</p></article>`;
  if (!pr && semPlano(p)) return `<article class="hero"><span class="hero-k">Plano de hoje</span><h3>O plano de hoje ainda não chegou.</h3><p class="hero-x">Quando o plano for gravado, as tarefas aparecem aqui. ${esc(p.nome)}, veja com o Carlos se ele não aparecer até o início do dia.</p></article>`;
  if (!pr && !lista(p).length) return `<article class="hero"><span class="hero-k">Sem tarefas hoje</span><h3>Nada marcado para você hoje.</h3><p>Quando algo chegar, aparece aqui.</p></article>`;
  if (!pr) return `<article class="hero feito"><span class="hero-k">Tudo resolvido</span><h3>O que era de hoje já está feito.</h3><p>Que bom ter você por aqui, ${esc(p.nome)} 🌷</p></article>`;
  const [t, g] = pr, m = t.m || '';
  const at = t.atraso ? quando(t.atraso) : g.id === 'recebidas' ? t.recebida?.quem === 'Kommo' ? 'trocada no Kommo' : `mandada ${t.recebida ? (t.recebida.quem === 'Carlos' ? 'pelo ' : 'pela ') + t.recebida.quem : 'para você'}` : g.id === 'agora' ? 'agora' : g.id === 'encerrar' ? 'antes de encerrar' : 'hoje';
  const marca = podeMarcar(p);
  return `<article class="hero ${g.c === 'red' ? 'urg' : ''}" data-hero="${t.id}">${g.c === 'red' ? '' : `<span class="hero-k">Próxima · ${esc(at)}</span>`}<h3>${esc(t.n)}</h3><p class="hero-x">${esc(t.x)}</p>${m ? `<p class="hero-m">${esc(m)}</p>` : ''}<div class="hero-a">${m ? `<div class="bandeja">${t.lead || ehPaciente(t.n) ? `<a class="copy kommo-abrir" href="${esc(hrefKommo(t.lead, t.n))}" target="_blank" rel="noopener" data-cop="proxima" data-ideia="modelo">Copiar e abrir no Kommo</a>` : '<button class="copy" data-a="copiar-hero">Copiar mensagem</button>'}` : ''}${marca ? `<button class="ghost" data-a="feito-hero">Feito</button>` : ''}</div><button class="link" data-a="foco-entrar">Uma por vez <span aria-hidden="true">›</span></button></div></article>`;
}

function frase(p) {
  const at = atrasadas(p).length, f = faltam(p).length;
  if (at) return `${at === 1 ? 'Uma coisa espera' : at + ' coisas esperam'} desde ontem ou antes. Comece por ${at === 1 ? 'esta pessoa' : 'estas pessoas'}.`;
  if (p.tarefas.length && !f) return esperandoDe(p).length ? 'O plano da manhã está feito. Falta responder quem escreveu no Kommo.' : kommoHoje(p).length ? 'O plano da manhã está feito. Faltam as tarefas do Kommo que vencem hoje.' : !kommoLido() ? 'O plano da manhã está feito. Conferindo o Kommo…' : `Tudo o que era de hoje está resolvido, ${p.nome}. Que dia 🌷`;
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
// sinais do Kommo (só metadados): respondeu e ninguém retornou em 2h; lead sem próximo passo
// Etapas de estoque/cadência (resgate, CTT, base, inativo...) não contam como "sem próximo passo": só as de negociação ativa.
const ETAPA_POOL = /^(resgate.*|ctt\s*\d*|inativo|ativo|base|alunos|empresas|contatos internos|ultima chance|última chance|negocia[cç][aã]o futura|paciente modelo)$/i;
// Quem já tem consulta marcada não espera resposta (Carlos, 14/12): sai da fila com consulta futura no Faccia (marcada ou confirmada) ou etapa "agendada" no Kommo. Venda ganha, sozinha, não tira.
const consultaFutura = x => { const agora = Date.now(); return (F?.agenda?.itens || []).some(a => a.p && a.p !== 'Reserva' && ['marcada', 'confirmada'].includes(a.st) && a.t > agora && mesmoNome(a.p, x.nome)); };
const agendadaNoKommo = x => { const e = String(x.etapa || ''); return /agendad/i.test(e) && !/n[aã]o\s+agendad/i.test(e); };
const esperaDeVerdade = x => !agendadaNoKommo(x) && !consultaFutura(x);
// Fila de leads: Renata e Isis veem os leads que entram nas duas listas (regra do Carlos, 17/12).
const minhaFila = (t, p) => ehDono(p) || t.dono === p.id || (!t.transferida && LEADS.includes(t.dono) && LEADS.includes(p.id));
const sinaisDe = (p, k) => { let it = F?.sinais?.[k] || []; if (k === 'semPasso') it = it.filter(t => !ETAPA_POOL.test(String(t.etapa || '').trim())); if (k === 'aguardando' || k === 'semRetorno') it = it.filter(esperaDeVerdade); return ehDono(p) ? it : it.filter(t => minhaFila(t, p)); };
const linkLead = x => x.id ? `<a class="nk" href="${KOMMO_URL}/leads/detail/${encodeURIComponent(x.id)}" target="_blank" rel="noopener">${esc(x.nome)}</a>` : esc(x.nome);
// ---------- responder agora (Carlos, 10/12: "entrou lead, tem que estar vivo") ----------
// Quem mandou mensagem no Kommo e ainda não teve resposta, do mais recente ao mais antigo. Atualiza a cada 2 minutos.
// Ordem da espera (22/12): 1) janela aberta, quem tem menos tempo restante no topo; 2) janela fechada, em grupo próprio,
// do mais recente para o mais antigo, com o uso de modelo aprovado. Quem não tem janela informada fica no meio.
const fmtRestam = n => n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ''}`;
const grupoJanela = x => x.situacao?.janela ? (x.situacao.janela.aberta ? 0 : 2) : 1;
const ordemEspera = (a, b) => grupoJanela(a) - grupoJanela(b)
  || (grupoJanela(a) === 0 ? (a.situacao.janela.restaMin - b.situacao.janela.restaMin) : (grupoJanela(a) === 2 ? (a.situacao.horas - b.situacao.horas) : ((b.minutos ?? b.horas * 60) - (a.minutos ?? a.horas * 60))));
// BEGIN passagem-fila (Carlos, 29/12): a Renata cuida da fila de leads das 9h às 17h30 (Bahia); a Isis, do fim da tarde em diante.
// Só muda o aviso e a ordem da espera de quem está na fila de leads (Renata e Isis). Deise e Carlos veem a lista como antes.
// O responsável no Kommo não muda. Horário em um lugar só: troque aqui quando o Carlos confirmar.
const FILA_RENATA = [9 * 60, 17 * 60 + 30];  // das 9h às 17h30; início da manhã a confirmar com o Carlos (o robô diz 8h30)
const FILA_FIM_DE_SEMANA = 'isis';           // sábado e domingo com a Isis (Carlos, 29/12); 'renata' = mesma regra dos dias úteis
const FILA_FERIADOS = [];                    // dias 'AAAA-MM-DD' com a fila da Isis o dia todo; vazio até o Carlos informar feriados
const FILA_QUEM_VE = ['renata', 'isis'];     // só a fila de leads; a Deise e o Carlos seguem a lista de antes
const agoraFila = () => (window.KF_TESTE && window.KF_TESTE.agora ? window.KF_TESTE.agora() : Date.now());
const minutoBahia = ms => { const p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)); const v = t => Number(p.find(x => x.type === t).value); return (v('hour') % 24) * 60 + v('minute'); };
const diaBahia = ms => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const semanaBahia = ms => new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' }).format(new Date(ms));
// quem está com a fila neste instante
const filaDe = ms => {
  const fds = ['Sat', 'Sun'].includes(semanaBahia(ms));
  if (FILA_FERIADOS.includes(diaBahia(ms)) || (fds && FILA_FIM_DE_SEMANA !== 'renata')) return 'isis';
  const m = minutoBahia(ms);
  return m >= FILA_RENATA[0] && m < FILA_RENATA[1] ? 'renata' : 'isis';
};
// escrita fora do horário da Renata: antes das 9h, a partir das 17h30, fim de semana e feriado (conforme a configuração acima)
const foraDoExpediente = ms => filaDe(ms) !== 'renata';
const foraDaEspera = x => { const t = Date.parse(x?.desde); return !Number.isNaN(t) && foraDoExpediente(t); };
const hm = m => (m % 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m / 60}h`);
// quando a Renata volta de fato (fim de semana, feriado ou noite: pode ser só na segunda)
const proximaRenata = ms => { for (let t = ms; t < ms + 8 * 864e5; t += 15 * 6e4) if (filaDe(t) === 'renata') return t; return ms; };
const diaNome = d => ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][new Date(d + 'T12:00:00Z').getUTCDay()];
const quandoRenata = ms => { const t = proximaRenata(ms), d = diaBahia(t); if (d === diaBahia(ms)) return `às ${hm(FILA_RENATA[0])}`; if (d === diaBahia(ms + 864e5)) return `amanhã às ${hm(FILA_RENATA[0])}`; return `na ${diaNome(d)} às ${hm(FILA_RENATA[0])}`; };
const textoFila = ms => (filaDe(ms) === 'renata' ? `Agora com a Renata; às ${hm(FILA_RENATA[1])} passa para a Isis.` : `Agora com a Isis; a Renata retoma ${quandoRenata(ms)}.`);
// ordem da espera. Base: janelas abertas, depois sem informação, depois fechadas (o que já era). Para quem está na fila de leads
// de manhã (Renata): dentro de cada grupo de janela aberta, primeiro quem tem menos de 2 h de janela, depois quem escreveu fora do horário.
const ordenaFila = (l, viewerId, ms, base) => {
  const manha = FILA_QUEM_VE.includes(viewerId) && filaDe(ms) === 'renata';
  const chave = x => {
    const j = x.situacao?.janela, g = j ? (j.aberta ? 0 : 2) : 1;
    if (!manha || g !== 0) return [g, 9];
    if (j.restaMin < 120) return [0, 0];
    return [0, foraDaEspera(x) ? 1 : 2];
  };
  return [...l].sort((a, b) => { const ka = chave(a), kb = chave(b); return (ka[0] - kb[0]) || (ka[1] - kb[1]) || base(a, b); });
};
// END passagem-fila
const esperandoDe = p => [...sinaisDe(p, 'aguardando'), ...sinaisDe(p, 'semRetorno')].sort(ordemEspera);
// tarefas do Kommo que vencem hoje (da própria pessoa): também impedem o "tudo resolvido"
const kommoHoje = p => ehDono(p) ? [] : pendDe(p).filter(t => t.atraso === 0);
// enquanto o Kommo não foi lido (abertura da página) ninguém diz "tudo resolvido": antes piscava verde e depois virava "esperam resposta"
const kommoLido = () => !!F && !F.pendenciasErro;
const aindaVivo = p => esperandoDe(p).length + kommoHoje(p).length;
const idadeEsp = x => x.minutos != null && x.minutos < 60 ? `${Math.max(1, x.minutos)} min` : x.horas != null ? `${x.horas}h` : '';
// o nome abre a ficha com três respostas prontas e, de lá, o Kommo (Carlos, 11/12)
const nomeEsp = x => `<button type="button" class="nk" data-hist="${esc(x.id || '')}" data-hn="${esc(x.nome)}" data-esp="${esc(chaveEsp(x))}" aria-label="Responder ${esc(x.nome)}">${esc(x.nome)}</button>`;
function blocoResponder(p, comDono) {
  const it = ordEsp(esperandoDe(p), p);
  if (!it.length) return '';
  const velhos = it.filter(x => (x.minutos ?? x.horas * 60) >= 120).length;
  let fechou = false;
  const manha = FILA_QUEM_VE.includes(p.id) && filaDe(agoraFila()) === 'renata', quem = FILA_QUEM_VE.includes(p.id) ? textoFila(agoraFila()) : '';
  const linhas = it.map(x => { const m = x.minutos ?? x.horas * 60, j = x.situacao?.janela, fo = manha && foraDaEspera(x); const sep = j && !j.aberta && !fechou ? (fechou = true, '<p class="pz-sep">Janela fechada · Modelo Meta</p>') : ''; return `${sep}<div class="pz pz-tocar" role="button" tabindex="0" data-hist="${esc(x.id || '')}" data-hn="${esc(x.nome)}" data-esp="${esc(chaveEsp(x))}" aria-label="Abrir ${esc(x.nome)}"><div class="pz-r pz-s">${idadeEsp(x) ? `<span class="idade${m >= 120 ? (x.horas >= 24 ? ' velha' : ' media') : ' nova'}">${idadeEsp(x)}</span>` : ''}<div><div class="pz-n"><b>${iconesTipo(x.tp)}<span>${esc(x.nome)}</span></b>${x.novo ? ' <span class="tag c-lil">novo</span>' : ''}</div><div class="ctx">${comDono ? esc(QUEM[x.dono] || x.dono) + ' · ' : ''}${x.etapa ? esc(x.etapa) + ' · ' : ''}escreveu às ${hora(x.desde)}${fo ? ' · fora do horário' : ''}${j?.aberta ? ` · <b class="nw ${j.restaMin <= 120 ? 'jan-urg' : ''}">resta ${fmtRestam(j.restaMin)}</b>` : ''}</div>${falaCartao(x)}</div></div></div>`; }).join('');
  const em = F?.sinais?.em && hora(F.sinais.em) ? `Dados do Kommo às ${hora(F.sinais.em)}.` : '';
  return `<section class="emalerta responder${velhos ? ' vivo' : ''}" id="g-responder"><h2><span class="nv">${velhos ? '<i class="pulso"></i>' : ''}Responder agora</span><span class="cont">${it.length}</span></h2><p class="d">Mandaram mensagem e ainda não tiveram resposta${velhos ? `; ${velhos} ${velhos === 1 ? 'espera' : 'esperam'} há 2 horas ou mais` : ''}. Some daqui quando alguém responder no Kommo. ${esc(em)}</p>${quem ? `<p class="ctx fila-quem">${quem}</p>` : ''}${linhas}</section>`;
}
function blocoSinais(p) {
  if (!F?.sinais) return '';
  const comDono = ehDono(p);
  if (comDono) pedirContagem();
  const sr = sinaisDe(p, 'semRetorno'), sp = sinaisDe(p, 'semPasso');
  let h = '';
  h += legendaTipo(comDono);
  if (sr.length) h += `<section class="emalerta vivo"><h2><span class="nv"><i class="pulso"></i>Esperando resposta</span><span class="cont">${sr.length}</span></h2><p class="d">Mandaram mensagem e ninguém respondeu há 2 horas ou mais.</p>${sr.map(x => `<div class="pz"><div class="pz-r pz-s"><span class="idade${x.horas >= 24 ? ' velha' : ' media'}">${x.horas}h</span><div><div class="pz-n"><b>${linkLead(x)}</b></div><div class="ctx">${x.etapa ? esc(x.etapa) + ' · ' : ''}desde ${hora(x.desde)}</div></div></div></div>`).join('')}</section>`;
  h += blocoSemPasso(p);
  return h;
}
function pendDe(p) {
  const it = F?.pendencias?.itens || [];
  return ehDono(p) ? it : it.filter(t => minhaFila(t, p));
}
// ---------- avisos do Faccia de hoje (só leitura): sem pagamento e tipo que mudou ----------
const hAg = a => a.h.replace(':00', 'h').replace(':', 'h');
function avisosFaccia() {
  if (!F?.agenda) return [];
  const out = [];
  for (const a of F.agenda.itens.filter(a => a.dia === F.agenda.hoje && a.p && a.p !== 'Reserva' && !['atendida', 'faltou'].includes(a.st))) {
    if (a.antes) out.push({ c: 'amb', n: `${a.p}: ${a.antes} virou ${a.tipo}`, x: `Hoje às ${hAg(a)}. Conferir orçamento e pagamento no Faccia antes do atendimento.` });
    if (a.tipo === '1ª consulta' && a.pg !== 'paga') out.push({ c: 'red', n: `${a.p}: 1ª consulta sem pagamento`, x: `Hoje às ${hAg(a)}. A consulta é paga antes; conferir no Faccia.` });
    else if (a.pg === 'a receber' || a.pg === 'parcial') out.push({ c: 'amb', n: `${a.p}: pagamento ${a.pg === 'parcial' ? 'parcial' : 'pendente'}`, x: `${a.tipo} hoje às ${hAg(a)}. Conferir no Faccia.` });
  }
  return out;
}
// alerta do plano com "k" (chave de uma tarefa do plano): sai sozinho quando essa tarefa é feita (16/12).
// Assim a pendência resolvida some da lista sem regravar o plano do dia.
const alertaResolvido = (p, a) => !!a.k && (p.tarefas || []).some(x => x.k === a.k && x.estado === 'feita');
function alertasDe(p) {
  const al = (p.plano?.alertas || []).filter(a => !alertaResolvido(p, a));
  if (CONFIRMA.includes(p.id) || ehDono(p)) al.push(...avisosFaccia());
  // quem espera resposta tem bloco próprio, ao vivo ("Responder agora")
  const velhas = pendDe(p).filter(t => t.atraso >= 3 && !t.antiga).sort((a, b) => b.atraso - a.atraso);
  if (velhas.length) al.push({ c: 'red', n: `${velhas.length} pendência${velhas.length > 1 ? 's' : ''} do Kommo parada${velhas.length > 1 ? 's' : ''} há 3 dias ou mais`, x: (() => { const nm = velhas.map(t => t.lead ? t.lead.nome : '').filter(n => n && !/^(auto)?lead[: #]/i.test(n)); return nm.length ? listaNomes(nm) + (nm.length > 3 ? '. Veja no Panorama.' : '.') : 'Veja quem está esperando no Panorama.'; })(), go: 'panorama' });
  return al;
}
function blocoAlertas(p) {
  const al = alertasDe(p);
  if (!al.length) return '';
  const ord = { red: 0, amb: 1, lil: 2, grn: 3, brn: 4 };
  al.sort((a, b) => (ord[a.c] ?? 5) - (ord[b.c] ?? 5));
  const temRed = al.some(a => (a.c || 'red') === 'red');
  return `<section id="g-alerta" class="emalerta${temRed ? ' vivo' : ''}"><h2><span class="nv"><i class="pulso"></i>Em alerta</span><span class="cont">${al.length}</span></h2>${al.map(a => `<div class="al al-${esc(a.c || 'red')}"${a.go ? ` data-vista="${a.go}" role="button" tabindex="0"` : ''}><i></i><div><b>${esc(a.n)}</b><span>${esc(a.x)}</span></div></div>`).join('')}</section>`;
}

// ---------- panorama: pendências do Kommo (há quanto tempo) e agenda dos próximos dias ----------
const QUEM = { renata: 'Renata', deise: 'Deise', isis: 'Isis', carlos: 'Carlos' };
function linhaPend(t, comDono) {
  const esq = t.atraso > 0 ? `<span class="idade${t.atraso >= 7 ? ' velha' : t.atraso >= 2 ? ' media' : ''}">${t.atraso} dia${t.atraso > 1 ? 's' : ''}</span>` : t.atraso === 0 ? `<time>${t.prazo ? hora(t.prazo) : 'hoje'}</time>` : `<time>${t.dia ? diaSemana(t.dia) + ' ' + dataCurta(t.dia) : '—'}</time>`;
  const nome = t.lead ? `<a class="nk" href="${esc(t.url)}" target="_blank" rel="noopener">${esc(t.lead.nome)}</a>` : esc(t.texto);
  const cod = t.lead ? `<a class="lead" href="${esc(t.url)}" target="_blank" rel="noopener">#${t.lead.id}</a>` : '';
  const etapa = t.lead ? [t.lead.funil, t.lead.etapa].filter(Boolean).join(' · ') : '';
  return `<div class="pz"><div class="pz-r pz-s">${esq}<div><div class="pz-n"><b>${nome}</b>${comDono ? ` · ${esc(QUEM[t.dono] || t.dono)}` : ''}</div><div class="ctx">${cod}${t.lead ? esc(t.texto) : ''}${etapa ? ` · ${esc(etapa)}` : ''}</div></div><button class="link lil" data-pia="${t.id}" aria-label="Perguntar à IA sobre ${t.lead ? esc(t.lead.nome) : esc(t.texto)}">IA</button></div></div>`;
}
function linhaAg(a) {
  return `<div class="ag"><time>${esc(a.h)}</time><div><b>${nomeK(a.p || '—')}</b><span>${esc(a.tipo)}${a.pg ? ' · ' + esc(a.pg) : ''}</span></div>${a.st ? `<span class="st c-${a.st === 'confirmada' ? 'lil' : a.st === 'atendida' ? 'grn' : a.st === 'faltou' ? 'red' : a.st === 'em atendimento' ? 'amb' : 'brn'}">${esc(a.st)}</span>` : ''}</div>`;
}
function panorama(p) {
  if (!F) return `<section id="panorama"><h2>Panorama</h2><p>Lendo o Kommo e o Faccia…</p></section>`;
  const comDono = ehDono(p);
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
  const em = F.pendencias && hora(F.pendencias.em) ? `Kommo às ${hora(F.pendencias.em)}` : '';
  return blocoSinais(p) + `<section id="panorama"><h2>Panorama<span class="cont">${esc(em)}</span></h2><p>Tarefas abertas no Kommo${comDono ? ' da equipe toda' : ''} e a agenda do Faccia. Toque no código para abrir o card.</p><div class="seg s3 pv" role="tablist">${abas.map(([k, l]) => `<button role="tab" aria-selected="${k === pv}" data-pv="${k}">${l}</button>`).join('')}</div><div class="pz-l">${c}</div>${pv === 'prox' ? '<p class="nota-f">A agenda é só leitura. Quem mexe nela é a Dra. Kamila, a Renata ou a Deise.</p>' : ''}</section>`;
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
// ---------- confirmar consulta: marcada e não confirmada a menos de 24h sobe ao topo (Carlos, 10/12) ----------
// Vem ao vivo do Faccia; sai sozinha quando a consulta aparece confirmada lá. Nada é gravado.
const CONFIRMA = ['deise'];
function aConfirmar() {
  if (!F?.agenda) return [];
  const agora = Date.now();
  return F.agenda.itens.filter(a => a.ini && a.st === 'marcada' && a.p && a.p !== 'Reserva' && a.ini > agora && a.ini - agora <= 864e5);
}
const nome1 = n => String(n || '').split(' ')[0];
const quandoAg = a => (a.dia === F.agenda.hoje ? 'hoje' : 'amanhã') + ' às ' + a.h.replace(':00', 'h').replace(':', 'h');
const msgConfirma = a => `Oi, ${nome1(a.p)}! Passando para confirmar ${/consulta/i.test(a.tipo) ? 'sua consulta' : 'seu horário'} com a Dra. Kamila ${quandoAg(a)} 🌷 Aqui é a Deise, da equipe da Dra. Kamila.\n\nPosso confirmar sua presença?`;
function blocoConfirmar(p) {
  if (!CONFIRMA.includes(p.id)) return '';
  const it = aConfirmar(); if (!it.length) return '';
  return `<section class="fim vivo conf" id="g-confirmar"><div class="fim-h"><h2><span class="nv"><i class="pulso"></i>Confirmar consulta</span></h2><span class="pill">${it.length}</span></div><p>Marcadas para as próximas 24 horas e ainda sem confirmação no Faccia. Saem daqui quando forem confirmadas lá.</p>${it.map(a => `<div class="task open"><div class="row"><span class="ck vazio"></span><div><div class="nm"><span class="dot d-red"></span>${nomeK(a.p)}<span class="prazo">${esc(quandoAg(a))}</span></div><div class="ctx">${esc(a.tipo)}${a.pg ? ' · ' + esc(a.pg) : ''}</div></div></div><div class="body"><div class="msg" data-txt>${esc(msgConfirma(a))}</div><div class="acoes"><button class="copy" data-copia>Copiar</button>${ehPaciente(a.p) ? `<a class="link kommo-abrir" href="${esc(hrefKommo(null, a.p))}" target="_blank" rel="noopener">Abrir no Kommo</a>` : ''}</div></div></div>`).join('')}</section>`;
}

function listaDoDia(p) {
  const ts = lista(p);
  let h = '';
  if (D.data > D.hoje) h += `<p class="aviso">Este é o plano de amanhã.</p>`;
  h += blocoEncerrar(p, ts) + GRUPOS.map(g => secao(p, g, ts)).join('');
  if (!ts.length) h += '<p class="vazio">O plano deste dia ainda não foi gravado.</p>';
  return h;
}

// ---------- tela única (Carlos, 11/12: "tudo tem que ficar na vista", "um hub para as funcionárias") ----------
// A tela Hoje junta o dia num lugar só: o pulso (feitas e a linha do dia), a próxima tarefa e seis quadros com nomes.
// Cada quadro mostra os primeiros nomes; o toque abre uma folha com a lista inteira, montada pelas mesmas funções de antes
// (cartões, adiar, mudar, transferir, desfazer, avaliar), então nada do modelo antigo ficou de fora.
// Em "Esperando", tocar no nome abre a ficha com três respostas da IA e só depois o Kommo.
let quadro = null;
const MAXQ = 4;
const CHEV = '<svg class="chev" viewBox="0 0 7 12" aria-hidden="true"><path d="M1 1l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const minLocal = iso => { const [h, m] = hora(iso).split(':').map(Number); return h * 60 + m; };
const corIdade = m => m < AVISO_MIN ? 'l' : m < 120 ? 'a' : 'r';
// a espera de cada pessoa: quem está na fila de leads de manhã recebe a ordem da passagem; os outros, a de sempre
const ordEsp = (l, p) => ordenaFila(l, p?.id, agoraFila(), ordemEspera);
// linha de tarefa num quadro: nome, e à direita o prazo ou há quanto tempo
function linhaT(t, k) {
  const feita = t.estado === 'feita', adiada = t.estado === 'adiada';
  const h = feita ? `✓ ${hora(t.raw.marcado_em)}` : adiada ? 'adiada' : t.atraso ? quando(t.atraso) : t.obrig ? 'ao fechar' : t.h || (t.nivel === 'agora' ? 'agora' : t.nivel === 'semana' ? 'semana' : 'hoje');
  const c = feita ? 'g' : adiada ? 'a' : t.atraso || t.obrig || t.nivel === 'agora' ? 'r' : t.nivel === 'semana' ? 'g' : 'a';
  return { n: nomeCaixa(t.n, ehNome(t)), h, c, hc: feita ? 'g' : t.atraso ? 'r' : '', at: `data-qa="${k}" data-qid="${t.id}"`, cls: feita ? 'feito' : '' };
}
// ícones de tipo e nível (22/12) antes do nome: 🏠 da casa, 📣 tráfego, 🌿 bio; ⭐ VIP, 👑 Queen
// ícone de tipo e nível (22/12): SVG no traço da página, com nome para leitor de tela e no título
function iconeTipo(k) { const TP = window.TipoPaciente?.ICONES; if (!TP || !TP[k]) return ''; return `<span class="tipo-ic" role="img" aria-label="${esc(TP[k].rotulo)}" title="${esc(TP[k].rotulo)}">${TP[k].svg}</span>`; }
function iconesTipo(tp) { if (!tp) return ''; return [tp.nivel ? iconeTipo(tp.nivel) : '', tp.tipo === 'casa' ? iconeTipo('casa') : (tp.tipo ? iconeTipo(tp.tipo) : '')].filter(Boolean).join(''); }
// legenda curta para a equipe; para o Carlos, a contagem do Faccia (só números)
let contagemNiv = null, contagemEm = 0;
function pedirContagem() { if (Date.now() - contagemEm < 600e3) return; contagemEm = Date.now(); funcao({ acao: 'contagem_niveis' }).then(c => { contagemNiv = c; render(); }).catch(() => { contagemNiv = { erro: true }; }); }
// Mapa de valores (24/12, só o Carlos): primeiro tratamento de quem entra como lead novo, demais orçamentos e valor por procedimento.
// Só números agregados vindos da função; a primeira montagem no servidor pode demorar, por isso o aviso fica na tela.
let mapaV = null, mapaAberto = false, mapaEm = 0;
function pedirMapa(forcar) {
  if (mapaV && mapaV.carregando) return;
  if (!forcar && mapaV && !mapaV.erro && Date.now() - mapaEm < 600e3) return;
  mapaEm = Date.now(); mapaV = { carregando: true }; render();
  funcao({ acao: 'mapa_valores' }).then(m => { mapaV = m && !m.erro ? m : { erro: true, msg: m?.erro || '' }; render(); })
    .catch(() => { mapaV = { erro: true, msg: '' }; render(); });
}
// ---------- resultado das sugestões copiadas (28/12, só você vê): agregados do servidor, grupo pequeno não mostra taxa ----------
// Trecho sem tipos de propósito: tests/copias-painel.test.js lê este bloco.
// BEGIN copias-painel (28/12)
let copiasV = null, copiasAberto = false, copiasEm = 0;
function pedirCopias(forcar) {
  if (copiasV && copiasV.carregando) return;
  if (!forcar && copiasV && !copiasV.erro && Date.now() - copiasEm < 600e3) return;
  copiasEm = Date.now(); copiasV = { carregando: true }; render();
  funcao({ acao: 'copias_resumo' }).then(m => { copiasV = m && !m.erro ? m : { erro: true }; render(); })
    .catch(() => { copiasV = { erro: true }; render(); });
}
const COPIAS_TELA = { gancho: 'Gancho da ficha', ficha: 'Resposta da ficha', proxima: 'Próxima', confirmar: 'Confirmar consulta', pergunta: 'Pergunte à IA', caminho: 'Caminho até a consulta', tarefa: 'Tarefa', lista: 'Lista', copia: 'Outra cópia' };
const COPIAS_SIT = { espera_janela_aberta: 'Espera, janela aberta', espera_janela_fechada: 'Espera, janela fechada', espera: 'Espera', ficha: 'Ficha', proxima: 'Próxima', confirmar: 'Confirmar', tarefa: 'Tarefa', lista: 'Lista', pergunta: 'Pergunta', caminho: 'Caminho' };
const COPIAS_ORIGEM = { casa: 'da casa', trafego: 'tráfego pago', bio: 'bio', '': 'origem sem dado' };
function copiasHtml() {
  if (!copiasAberto) return '<p class="leg-c"><button type="button" class="mapa-btn" data-a="copias-abrir">Resultado das sugestões copiadas (só você vê)</button></p>';
  return '<h3 class="mapa-h">Resultado das sugestões copiadas</h3>' + copiasCorpo();
}
function copiasCorpo() {
  if (!copiasV || copiasV.carregando) return '<div class="mapa-v" role="status"><p class="leg-c">Lendo as sugestões copiadas…</p></div>';
  if (copiasV.erro) return '<div class="mapa-v" role="alert"><p class="leg-c">Não consegui ler agora.</p><p class="leg-c"><button type="button" class="mapa-btn" data-a="copias-atualizar">Tentar de novo</button></p></div>';
  const grupos = copiasV.grupos || [], minimo = copiasV.minimo || 30;
  if (!grupos.length) return '<div class="mapa-v"><p class="leg-c">Ainda estamos começando: nenhuma sugestão copiada foi cruzada. Os resultados aparecem sete dias depois de cada cópia.</p></div>';
  const pct = v => (v === null || v === undefined) ? 'sem dado' : v + '%';
  const linhas = grupos.map(g => {
    const tela = COPIAS_TELA[g.tela] || esc(g.tela), sit = COPIAS_SIT[g.situacao] || esc(g.situacao);
    const rot = [tela, sit && sit !== tela ? sit : '', COPIAS_ORIGEM[g.origem] || esc(g.origem || 'origem sem dado')].filter(Boolean).join(' · ');
    const orienta = g.orienta === 'sim' ? 'sim' : 'ainda não';
    return g.visivel
      ? `<tr><th scope="row">${rot}</th><td data-l="Copiadas">${g.n}</td><td data-l="Enviadas">${g.enviadas}</td><td data-l="Respondeu">${pct(g.resposta)}</td><td data-l="Agendou">${pct(g.agendamento)}</td><td data-l="Pagou">sem dado</td><td data-l="Pode orientar a IA">${orienta}</td></tr>`
      : `<tr><th scope="row">${rot}<br><small>poucos casos (mínimo ${minimo})</small></th><td data-l="Copiadas">${g.n}</td><td data-l="Enviadas">${g.enviadas}</td><td data-l="Respondeu">—</td><td data-l="Agendou">—</td><td data-l="Pagou">—</td><td data-l="Pode orientar a IA">—</td></tr>`;
  }).join('');
  const cab = '<thead><tr><th scope="col">Grupo</th><th scope="col">Copiadas</th><th scope="col">Enviadas</th><th scope="col">Respondeu</th><th scope="col">Agendou</th><th scope="col">Pagou</th><th scope="col">Pode orientar a IA</th></tr></thead>';
  return `<div class="mapa-v">
    <p class="leg-c"><span>Taxas só com ${minimo} ou mais sugestões enviadas no grupo. Pagamento: sem dado nesta etapa.</span></p>
    <div class="mapa-tab-w"><table class="mapa-t copias-t">${cab}<tbody>${linhas}</tbody></table></div>
    ${classesHtml(copiasV.classes)}
    <p class="leg-c"><button type="button" class="mapa-btn" data-a="copias-atualizar">Atualizar</button></p>
  </div>`;
}
// como as sugestões cruzadas saíram (29/12, só o Carlos): contagem; porcentagem só com o mínimo no total
function classesHtml(c) {
  if (!c || !c.total) return '';
  const linha = (rot, x) => `<tr><th scope="row">${rot}</th><td data-l="Casos"><span>${x.n}${c.porcentagem ? ` <small>(${Math.round(x.n / c.total * 100)}%)</small>` : ''}</span></td><td data-l="Perguntas simples">${x.simples}</td></tr>`;
  return `<h4 class="mapa-h">Como as sugestões saíram</h4>
    <div class="mapa-tab-w"><table class="mapa-t copias-t"><thead><tr><th scope="col">Saída</th><th scope="col">Casos</th><th scope="col">Perguntas simples</th></tr></thead><tbody>${linha('Enviada igual', c.igual)}${linha('Enviada com ajuste', c.ajuste)}${linha('Não enviada', c.nao_enviada)}</tbody></table></div>
    <p class="leg-c"><span>${c.porcentagem ? 'Porcentagem com ' + c.minimo + ' ou mais cruzadas.' : 'Só a contagem: porcentagem a partir de ' + c.minimo + ' cruzadas.'} Perguntas simples: endereço, estacionamento, nota fiscal e como funciona.</span></p>`;
}
// END copias-painel
function mapaHtml() {
  if (!mapaAberto) return '<p class="leg-c"><button type="button" class="mapa-btn" data-a="mapa-abrir">Mapa de valores (só você vê)</button></p>';
  if (!mapaV || mapaV.carregando) return '<div class="mapa-v" role="status"><p class="leg-c">Montando o mapa com o Faccia. Na primeira vez pode levar alguns minutos; depois fica guardado por 24 h.</p></div>';
  if (mapaV.erro) return `<div class="mapa-v" role="alert"><p class="leg-c">Não consegui montar o mapa agora.${mapaV.msg ? ' ' + esc(mapaV.msg) : ''}</p><p class="leg-c"><button type="button" class="mapa-btn" data-a="mapa-atualizar">Tentar de novo</button></p></div>`;
  const R = v => Math.round(Number(v) || 0).toLocaleString('pt-BR');
  const linha = (rot, r) => r
    ? `<tr><th scope="row">${esc(rot)}</th><td>${r.n}</td><td>${R(r.mediana)}</td><td>${R(r.p25)} a ${R(r.p75)}</td><td>${R(r.min)} a ${R(r.max)}</td></tr>`
    : `<tr><th scope="row">${esc(rot)}</th><td colspan="4">Sem dados no período.</td></tr>`;
  const cab = '<thead><tr><th scope="col">Grupo</th><th scope="col">Qtd.</th><th scope="col">Mediana</th><th scope="col">Meio</th><th scope="col">Total</th></tr></thead>';
  const procs = (mapaV.por_procedimento || []).map(p => linha(p.nome, p)).join('');
  const quando = mapaV.em ? new Date(mapaV.em).toLocaleString('pt-BR', { timeZone: 'America/Bahia', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
  return `<div class="mapa-v">
    <p class="leg-c"><span>Faccia desde dez/25 · ${mapaV.orcamentos_aprovados} orçamentos aprovados · Qtd.: pacientes no primeiro grupo, orçamentos no segundo</span></p>
    <p class="leg-c"><span>Valores em reais. Meio: 25 a 75% dos casos. Total: do menor ao maior valor.</span></p>
    <div class="mapa-tab-w"><table class="mapa-t">${cab}<tbody>${linha('Primeiro tratamento de lead novo', mapaV.novas?.primeiro_tratamento)}${linha('Demais orçamentos (casa)', mapaV.casa)}</tbody></table></div>
    ${procs ? `<h3 class="mapa-h">Por procedimento (valor unitário, 20 primeiros)</h3><div class="mapa-tab-w"><table class="mapa-t">${cab.replace('Grupo', 'Procedimento')}<tbody>${procs}</tbody></table></div>` : ''}
    <p class="leg-c"><button type="button" class="mapa-btn" data-a="mapa-atualizar">Atualizar</button> <span>${quando ? 'Atualizado ' + quando : ''}</span></p>
  </div>`;
}
function legendaTipo(dono) {
  const TP = window.TipoPaciente?.ICONES; if (!TP) return '';
  // 26/12 (Carlos): legenda numa linha só, com rótulo curto; o nome completo segue no aria-label e no título do ícone
  const CURTO = { casa: 'Casa', vip: 'VIP', queen: 'Queen', trafego: 'Tráfego', bio: 'Bio' };
  const itens = ['casa', 'vip', 'queen', 'trafego', 'bio'].map(k => `<span class="leg-i">${iconeTipo(k)}${esc(CURTO[k])}</span>`).join('');
  let c = '';
  if (dono && contagemNiv) {
    if (contagemNiv.erro) c = '<p class="leg-c">Não consegui contar agora.</p>';
    else if (contagemNiv.pronta === false) c = '<p class="leg-c">A base do Faccia ainda está sendo montada.</p>';
    else c = `<p class="leg-c"><span>Faccia desde dez/25, só você vê:</span> <span>${iconeTipo('vip')} ${contagemNiv.vip} VIP</span> <span>${iconeTipo('queen')} ${contagemNiv.queen} Queen</span> <span class="nowrap">${iconeTipo('casa')} ${contagemNiv.da_casa} da casa de ${contagemNiv.pacientes} pacientes</span></p>`;
  }
  return `<div class="leg-tipo"><p class="leg-l">${itens}</p>${c}</div>`;
}
// Prévia no cartão (28/12, Carlos): a fala mais recente, em até três linhas, sem reticências. Se houver mais, "continua na ficha".
const MIDIA_NOME = { picture: 'Mandou uma foto', image: 'Mandou uma foto', video: 'Mandou um vídeo', file: 'Mandou um documento', document: 'Mandou um documento', sticker: 'Mandou uma figurinha', location: 'Mandou uma localização', contact: 'Mandou um contato' };
const PREVIA_MAX = 72;  // três linhas no cartão a 390 px (conferido na captura)
function cortaEmPalavra(t, max) {
  if (t.length <= max) return { t, cortou: false };
  const c = t.slice(0, max), k = c.lastIndexOf(' ');
  return { t: (k > max * 0.5 ? c.slice(0, k) : c).replace(/[ ,;:–-]+$/, '').trim(), cortou: true };
}
function falaCartao(x) {
  const p = previaEsp(x);
  if (!p) return '';
  return `<div class="pz-f">${p.tag ? `<span class="fala-tag">${esc(p.tag)}</span> ` : ''}${esc(p.texto)}${p.mais ? ' · <span class="pz-mais">continua na ficha</span>' : ''}</div>`;
}
function previaEsp(x) {
  const f = x.falas || [], ult = f[f.length - 1];
  if (x.falasAtrasadas) return null;
  if (!ult) return x.audiosSemTexto ? { tag: '', texto: x.audiosSemTexto > 1 ? 'Mandaram áudios' : 'Mandou um áudio', mais: false } : null;
  const mais = f.length > 1 || !!x.falasDeFora || (!!x.audiosSemTexto && !!ult.texto);
  if (!ult.texto) return { tag: '', texto: (ult.tipo === 'voice' || ult.tipo === 'audio') ? 'Mandou um áudio' : (MIDIA_NOME[ult.tipo] || 'Mandou uma mensagem'), mais };
  const c = cortaEmPalavra(String(ult.texto).replace(/\s+/g, ' '), PREVIA_MAX);
  return { tag: ult.transcrito ? 'áudio transcrito' : '', texto: c.t, mais: mais || c.cortou };
}
// Sinal curto na linha pequena da tela inicial (cabe numa linha a 375 px); fala de texto não aparece aqui
function sinalEsp(x) {
  const f = x.falas || [], ult = f[f.length - 1];
  if (x.falasAtrasadas) return '';
  if (ult && !ult.texto) return (ult.tipo === 'voice' || ult.tipo === 'audio') ? 'Mandou áudio' : (ult.tipo === 'picture' || ult.tipo === 'image') ? 'Mandou foto' : '';
  if (!ult && x.audiosSemTexto) return 'Mandou áudio';
  return '';
}
function linhaEsp(x, comDono) {
  const m = minDesde(x);
  const jn = x.situacao?.janela;  // o que explica a ordem: quem tem janela aberta mostra quanto resta; o resto, que usa modelo
  return { n: nomeCaixa(x.nome), ico: iconesTipo(x.tp), sinal: sinalEsp(x), h: jn ? (jn.aberta ? `resta ${fmtRestam(jn.restaMin)}` : 'Modelo Meta') : idadeEsp({ ...x, minutos: m, horas: Math.floor(m / 60) }), c: corIdade(m), hc: m >= 120 ? 'r' : m >= AVISO_MIN ? 'a' : '', at: `data-hist="${esc(x.id || '')}" data-hn="${esc(x.nome)}" data-esp="${esc(chaveEsp(x))}"`, cls: x.novo ? 'forte' : '' };
}
const linhaPendQ = t => ({ n: t.lead?.nome ? nomeCaixa(t.lead.nome) : t.texto, ico: iconesTipo(t.tp), h: t.atraso > 0 ? `${t.atraso} dia${t.atraso > 1 ? 's' : ''}` : t.prazo ? hora(t.prazo) : t.dia ? `${diaSemana(t.dia)} ${dataCurta(t.dia)}` : 'Kommo', c: t.atraso > 0 ? 'r' : 'l', at: `data-qa="${t.atraso < 0 ? 'vem' : 'hoje'}"` });
// procura a paciente que espera, para a ficha saber desde quando e em que etapa ela está
const acharEsp = k => (F?.sinais ? [...(F.sinais.aguardando || []), ...(F.sinais.semRetorno || [])] : []).find(x => chaveEsp(x) === k) || null;

function blocoSemPasso(p) {
  const sp = sinaisDe(p, 'semPasso'), comDono = ehDono(p);
  if (!sp.length) return '';
  return `<details class="mais" data-det="sempasso"${abertos.has('sempasso') ? ' open' : ''}><summary><span><b>Sem próximo passo · ${sp.length}</b><small>Leads abertos no Kommo sem nenhuma tarefa marcada</small></span><span class="chev">›</span></summary><div class="mais-c">${sp.slice(0, 40).map(x => `<div class="sp-row"><b class="sp-n">${linkLead(x)}</b><span class="sp-e">${esc(x.etapa)}</span></div>`).join('')}${sp.length > 40 ? `<p class="nota-f">E mais ${sp.length - 40} no Kommo.</p>` : ''}</div></details>`;
}
function blocoKommo(itens, titulo, nota, comDono) {
  if (!itens.length) return '';
  return `<section><h2>${titulo}<span class="cont">${itens.length}</span></h2><p class="d">${nota}</p>${itens.map(t => linhaPend(t, comDono)).join('')}</section>`;
}
const vazioQ = t => `<p class="vazio-p">${t}</p>`;

function quadrosEquipe(p) {
  const ts = lista(p), lido = kommoLido(), comDono = ehDono(p);
  const gAtr = grupoId('atrasadas'), gSem = grupoId('semana');
  const atr = doGrupo(ts, gAtr).filter(aberta);
  const doDia = ['recebidas', 'agora', 'hoje'].flatMap(g => doGrupo(ts, grupoId(g)));
  const ob = ts.filter(t => t.obrig), kh = kommoHoje(p);
  const hoje = [...ob, ...doDia];
  const hojeAb = hoje.filter(aberta);
  const esp = ordEsp(esperandoDe(p), p), velhos = esp.filter(x => minDesde(x) >= 120).length;
  const al = alertasDe(p), sp = sinaisDe(p, 'semPasso'), alRed = al.some(a => (a.c || 'red') === 'red');
  const ag = F?.agenda ? F.agenda.itens.filter(a => a.dia === F.agenda.hoje) : [];
  const cf = CONFIRMA.includes(p.id) ? aConfirmar() : [];
  const sem = doGrupo(ts, gSem).filter(aberta), vt = voltamDe(p);
  const fut = pendDe(p).filter(t => t.atraso < 0 && t.dia && difDias(t.dia, D.data) <= 7).sort((a, b) => (a.prazo || a.dia || '9').localeCompare(b.prazo || b.dia || '9'));
  const agFut = F?.agenda ? F.agenda.itens.filter(a => a.dia > F.agenda.hoje && a.p && a.p !== 'Reserva') : [];
  return [
    { k: 'esp', l: 'Esperando', t: 'Esperando resposta', n: lido ? esp.length : '…', st: !lido ? 'esp' : esp.length ? (velhos ? 'red' : 'amb') : 'ok', vivo: true,
      rows: esp.map(x => linhaEsp(x, comDono)), vazio: !lido ? 'Conferindo o Kommo…' : 'Ninguém esperando resposta',
      html: () => { if (comDono) pedirContagem(); return legendaTipo(comDono) + (blocoResponder(p, comDono) || vazioQ(lido ? 'Ninguém esperando resposta no Kommo 🌷' : 'Conferindo o Kommo…')); } },
    { k: 'atr', l: 'Atrasadas', t: 'Atrasadas', n: atr.length, st: atr.length ? 'red' : 'ok',
      rows: atr.map(t => linhaT(t, 'atr')), vazio: 'Nada ficou para trás. Obrigado 🌷',
      html: () => secao(p, gAtr, ts) || '' },
    { k: 'hoje', l: 'Para hoje', t: 'Para hoje', n: hojeAb.length + kh.length, st: hojeAb.some(t => t.nivel === 'agora' || (t.obrig && diaEncerrado())) ? 'red' : hojeAb.length + kh.length ? 'amb' : 'ok',
      rows: [...hojeAb.map(t => linhaT(t, 'hoje')), ...kh.map(linhaPendQ), ...hoje.filter(t => !aberta(t)).map(t => linhaT(t, 'hoje'))], vazio: ts.length ? 'Tudo feito' : 'Plano ainda não gravado',
      html: () => (D.data > D.hoje ? '<p class="aviso">Este é o plano de amanhã.</p>' : '') + blocoEncerrar(p, ts) + ['recebidas', 'agora', 'hoje'].map(g => secao(p, grupoId(g), ts)).join('') + blocoKommo(kh, 'Do Kommo, vencem hoje', 'Tarefas abertas no Kommo com prazo para hoje. Toque no código para abrir o card.', comDono) + (comDono ? '' : blocoMandadas(p)) + (hoje.length || kh.length ? '' : vazioQ(ts.length ? 'O que era de hoje está feito 🌷' : 'O plano deste dia ainda não foi gravado.')) },
    { k: 'radar', l: 'Radar', t: 'Radar', n: al.length + (sp.length ? 1 : 0), st: alRed ? 'red' : al.length || sp.length ? 'amb' : 'ok',
      rows: [...al.sort((a, b) => ((a.c || 'red') === 'red' ? 0 : 1) - ((b.c || 'red') === 'red' ? 0 : 1)).map(a => ({ n: a.n, h: '', c: { red: 'r', amb: 'a', lil: 'l', grn: 'g' }[a.c || 'red'] || 'a', at: 'data-qa="radar"', cls: 'long' })), ...(sp.length ? [{ n: `${pl(sp.length, 'lead sem próximo passo', 'leads sem próximo passo')}`, h: 'Kommo', c: 'a', at: 'data-qa="radar"' }] : [])],
      vazio: F ? 'Nada fora do lugar' : 'Lendo o Kommo e o Faccia…',
      html: () => (blocoAlertas(p) || '') + blocoSemPasso(p) || vazioQ('Nada fora do lugar agora. Eu sigo de olho no Kommo e no Faccia.') },
    { k: 'agenda', l: CONFIRMA.includes(p.id) && cf.length ? 'Confirmar' : 'Agenda', t: 'Agenda de hoje', n: cf.length || (F?.agenda ? ag.length : '…'), st: cf.length ? 'red' : 'azul',
      rows: [...cf.map(a => ({ n: nomeCaixa(a.p), h: quandoAg(a).replace(' às ', ' '), c: 'r', hc: 'r', at: 'data-qa="agenda"' })), ...ag.filter(a => !cf.includes(a)).map(a => ({ n: nomeCaixa(a.p) || '—', h: a.h, c: a.st === 'atendida' ? 'g' : a.st === 'faltou' ? 'r' : a.st === 'confirmada' ? 'l' : '', at: 'data-qa="agenda"', cls: a.st === 'atendida' ? 'feito' : '' }))],
      vazio: F?.agenda ? 'Nada marcado hoje' : F?.agendaErro ? 'Faccia fora do ar' : 'Lendo o Faccia…',
      html: () => blocoConfirmar(p) + `<section id="agenda-viva"><h2>Agenda de hoje<span class="cont">ao vivo do Faccia</span></h2>${agendaHoje()}</section>` },
    { k: 'vem', l: 'Vem por aí', t: 'Vem por aí', n: vt.length + sem.length + fut.length, st: 'azul',
      rows: [...vt.map(x => ({ n: nomeCaixa(x.n, !!x.lead) || '—', h: `volta ${diaSemana(x.volta)}`, c: 'l', at: 'data-qa="vem"' })), ...sem.map(t => linhaT(t, 'vem')), ...fut.map(linhaPendQ)],
      vazio: 'Nada combinado para os próximos dias',
      html: () => blocoVoltam(vt, comDono) + secao(p, gSem, ts) + blocoKommo(fut, 'No Kommo, próximos 7 dias', 'Tarefas com prazo marcado no Kommo.', comDono) + (agFut.length ? `<section><h2>Agenda dos próximos dias<span class="cont">Faccia</span></h2>${[...new Set(agFut.map(a => a.dia))].slice(0, 5).map(d => `<h4 class="dia">${diaSemana(d)}, ${dataCurta(d)}</h4><div class="agenda">${agFut.filter(a => a.dia === d).map(linhaAg).join('')}</div>`).join('')}</section>` : '') || vazioQ('Nada combinado para os próximos dias.') },
    ...(LEADS.includes(p.id) && CAD ? [quadroCad()] : [])
  ];
}
// Como conduzir o lead (Carlos, 14/12): quadro fixo da Renata e da Isis com as regras da skill cadencias-kf (cadencia.js).
const CAD = window.CADENCIA || null;
function quadroCad() {
  return { k: 'cad', l: 'Como conduzir', t: 'Como conduzir o lead', n: CAD.regras.length, st: 'azul',
    rows: CAD.regras.map(r => ({ n: r.curta, h: '', c: 'l', at: 'data-qa="cad"' })), vazio: '',
    html: blocoCad };
}
function blocoCad() {
  const it = l => l.map(x => `<li>${esc(x)}</li>`).join('');
  return `<section class="cad"><h2>Cinco passos</h2><p class="d">Como conduzir a conversa até a consulta presencial.</p><ol class="cad-r">${CAD.regras.map(r => `<li><b>${esc(r.curta)}</b><br>${esc(r.x)}</li>`).join('')}</ol></section>
<section class="cad"><h2>Perguntas para abrir a conversa</h2><p class="d">Uma por vez. Troque o que estiver entre colchetes pelo horário confirmado pela equipe.</p><ul class="if">${CAD.perguntas.map(q => `<li><span data-txt>${esc(q)}</span> <button class="mini" data-a="cad-copiar">Copiar</button></li>`).join('')}</ul></section>
<section class="cad"><h2>Onde a conversa para</h2><ul class="cad-l">${it(CAD.esfria)}</ul></section>
<section class="cad"><h2>Tratamento</h2><p class="d">${esc(CAD.tratamento)}</p></section>`;
}
// linhas que a IA recebe junto do pedido, para as sugestões seguirem a mesma cadência
const REGRAS_CAD = 'Siga a cadência da KF: uma pergunta aberta por mensagem, responder primeiro ao que a pessoa disse, explicar o que a consulta presencial entrega antes de qualquer valor, dizer o valor só da consulta quando perguntado, e oferecer dois horários concretos quando houver interesse. Valor de tratamento, desconto e parcela não entram por mensagem. Toda mensagem termina com uma pergunta. Não peça foto do rosto nem mande perguntas de roteiro em bloco.';

function quadrosCarlos(p) {
  const eq = D.pessoas.filter(x => ehEquipe(x)), lido = kommoLido();
  const av = D.avaliar || [], esp = ordEsp(esperandoDe(p), p), al = alertasDe(p), sp = sinaisDe(p, 'semPasso');
  const alRed = al.some(a => (a.c || 'red') === 'red'), ts = lista(p);
  const ag = F?.agenda ? F.agenda.itens.filter(a => a.dia === F.agenda.hoje) : [];
  return [
    { k: 'aval', l: 'Avaliar', t: 'Para você avaliar', n: av.length, st: av.length ? 'amb' : 'ok',
      rows: av.map(a => ({ n: nomeCaixa(a.n, !!a.lead) || TIPO_FILA(a), h: a.quem || '', c: 'l', at: 'data-qa="aval"', cls: 'forte' })), vazio: 'Nada esperando você',
      html: () => filaCarlos() },
    { k: 'radar', l: 'Radar', t: 'Radar', n: al.length + (sp.length ? 1 : 0), st: alRed ? 'red' : al.length || sp.length ? 'amb' : 'ok',
      rows: [...al.map(a => ({ n: a.n, h: '', c: { red: 'r', amb: 'a', lil: 'l', grn: 'g' }[a.c || 'red'] || 'a', at: 'data-qa="radar"', cls: 'long' })), ...(sp.length ? [{ n: pl(sp.length, 'lead sem próximo passo', 'leads sem próximo passo'), h: 'Kommo', c: 'a', at: 'data-qa="radar"' }] : [])],
      vazio: F ? 'Nada fora do lugar' : 'Lendo o Kommo e o Faccia…',
      html: () => (blocoAlertas(p) || '') + blocoSemPasso(p) || vazioQ('Nada fora do lugar agora.') },
    { k: 'esp', l: 'Esperando', t: 'Esperando resposta', n: lido ? esp.length : '…', st: !lido ? 'esp' : esp.length ? (esp.some(x => minDesde(x) >= 120) ? 'red' : 'amb') : 'ok', vivo: true,
      rows: esp.map(x => linhaEsp(x, true)), vazio: !lido ? 'Conferindo o Kommo…' : 'Ninguém esperando',
      html: () => { pedirContagem(); return legendaTipo(true) + (blocoResponder(p, true) || vazioQ('Ninguém esperando resposta no Kommo 🌷')); } },
    { k: 'equipe', l: 'Equipe', t: 'Equipe', n: eq.reduce((s, x) => s + lista(x).filter(t => t.estado === 'feita').length, 0), de: eq.reduce((s, x) => s + lista(x).length, 0), st: eq.some(x => atrasadas(x).length) ? 'red' : 'azul',
      rows: eq.map(x => { const l = lista(x), a = atrasadas(x).length; return { n: x.nome, h: a ? pl(a, 'atrasada', 'atrasadas') : `${l.filter(t => t.estado === 'feita').length} de ${l.length} feitas`, c: a ? 'r' : 'g', hc: a ? 'r' : '', at: 'data-qa="equipe"' }; }),
      vazio: 'Sem equipe no plano',
      html: () => cartas() + blocoVoltam(D.voltam || [], true) + resumoDia() },
    { k: 'meu', l: 'Meu dia', t: 'Meu dia', n: ts.filter(aberta).length, st: ts.some(t => aberta(t) && (t.atraso || (t.obrig && diaEncerrado()))) ? 'red' : ts.some(aberta) ? 'amb' : 'ok',
      rows: [...ts.filter(aberta), ...ts.filter(t => !aberta(t))].map(t => linhaT(t, 'meu')), vazio: 'Nada para você hoje',
      html: () => resumoTopo(p) + `<p class="sub meu">${esc(p.plano?.sub || '')}</p>` + listaDoDia(p) },
    { k: 'clinica', l: 'Na clínica', t: 'Na clínica hoje', n: F?.agenda ? ag.length : '…', st: 'azul',
      rows: ag.map(a => ({ n: nomeCaixa(a.p) || '—', h: a.h, c: a.st === 'atendida' ? 'g' : a.st === 'faltou' ? 'r' : a.st === 'confirmada' ? 'l' : '', at: 'data-qa="clinica"', cls: a.st === 'atendida' ? 'feito' : '' })),
      vazio: F?.agenda ? 'Nada marcado hoje' : 'Lendo o Faccia…',
      html: () => `<section><h2>Agenda de hoje<span class="cont">Faccia, só leitura</span></h2>${agendaHoje()}</section><section><h2>Feito hoje pela equipe</h2>${feitoHoje()}</section>` }
  ];
}
const quadrosDe = p => ehDono(p) ? quadrosCarlos(p) : quadrosEquipe(p);
// ordem dos quadros (Carlos, 11/12: "coloque em cima as prioridades, que nem esperando e radar"):
// primeiro o que pede ação agora (vermelho), depois o de hoje (amarelo), depois o resto; no empate vale a ordem fixa abaixo
const ORDEM_Q = ['esp', 'radar', 'atr', 'hoje', 'meu', 'aval', 'agenda', 'equipe', 'clinica', 'cad', 'vem'];
const PESO_Q = { red: 0, amb: 1, esp: 1, neu: 2, ok: 3 };
const ordQ = qs => qs.map((q, i) => ({ q, i })).sort((a, b) => (PESO_Q[a.q.st] ?? 2) - (PESO_Q[b.q.st] ?? 2) || ((ORDEM_Q.indexOf(a.q.k) + 1 || 99) - (ORDEM_Q.indexOf(b.q.k) + 1 || 99)) || a.i - b.i).map(x => x.q);

// ---------- líquido no carregamento (Carlos, 22/12) ----------
// Enquanto a página lê as tarefas (D), o Faccia e o Kommo (F), cada caixa se enche devagar com um líquido na própria cor.
// Não existe porcentagem real: o nível sobe desacelerando até 90% e só completa quando a fonte daquela caixa responde.
// O líquido é só pintura por cima do vidro da caixa: nada espera por ele, e os dados aparecem assim que chegam.
// Vale só para a primeira leitura; nas atualizações em segundo plano o conteúdo fica como está.
// Se a fonte falha ou passa de 30 segundos, o líquido escoa e a caixa mostra o aviso dela ("Faccia fora do ar" etc.).
const LIQ = { lida: { D: false, F: false }, est: new Map(), raf: 0, t: 0 };
const LIQ_PARADO = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const FONTE_Q = { atr: 'D', meu: 'D', aval: 'D', equipe: 'D', cad: 'D' };  // as outras caixas dependem do Faccia ou do Kommo
const COR_Q = { red: 'red', amb: 'amb', ok: 'grn' };  // sem cor de alerta: azul-claro
// Enquanto carrega, a caixa ainda não sabe a cor de hoje: enche em azul-claro e só ganha a cor dela no fim (Carlos, 22/12).
const liqCor = (el, e) => e.fase === 'carga' ? 'azul' : el.dataset.cor || 'azul';
function liqFim(fonte, falhou) {
  LIQ.lida[fonte] = true;
  for (const e of LIQ.est.values()) if (e.fonte === fonte && e.fase === 'carga') liqSoltar(e, falhou);
  liqLigar();
}
function liqSoltar(e, falhou) {
  if (falhou) { e.fase = 'seca'; e.alvo = -0.08; e.taxa = 1.5; }
  else { e.fase = 'fim'; e.alvo = 1.12; e.taxa = 2.4; }
}
// depois de cada desenho: põe o líquido nas caixas que ainda esperam a fonte, no nível em que ele já estava
function liqSync() {
  document.querySelectorAll('[data-lq]').forEach(el => {
    const k = el.dataset.lq, fonte = el.dataset.fonte;
    let e = LIQ.est.get(k);
    if (!e && !LIQ.lida[fonte]) { e = { n: 0, alvo: 0.9, taxa: 0.3, fonte, fase: 'carga', t0: performance.now(), sai: 0 }; LIQ.est.set(k, e); }
    if (!e) return;
    let l = el.querySelector(':scope > .liq');
    if (!l) {
      l = document.createElement('div'); l.className = 'liq'; l.setAttribute('aria-hidden', 'true');
      l.innerHTML = '<div class="liq-c"><div class="liq-s"><i></i><i></i></div></div>';
      el.prepend(l); el.classList.add('liqd');
    }
    l.dataset.lk = k; l.dataset.cor = liqCor(el, e);
    liqPintar(l, e, performance.now());
  });
  liqLigar();
}
function liqPintar(l, e, t) {
  l.style.setProperty('--nv', Math.max(0, Math.min(1, e.n)).toFixed(4));
  l.style.opacity = e.fase === 'sai' ? Math.max(0, (e.sai - t) / 700).toFixed(3) : '';
}
function liqLigar() { if (!LIQ.raf && LIQ.est.size) { LIQ.t = performance.now(); LIQ.raf = requestAnimationFrame(liqQuadro); } }
function liqQuadro(t) {
  const dt = Math.min(0.1, Math.max(0, (t - LIQ.t) / 1000)); LIQ.t = t; LIQ.raf = 0;
  for (const [k, e] of LIQ.est) {
    if (e.fase === 'carga' && t - e.t0 > 30000) liqSoltar(e, true);
    if (LIQ_PARADO.matches) { if (e.fase === 'carga') e.n = 0.5; else LIQ.est.delete(k); continue; }  // sem movimento: nível fixo e some de uma vez
    if (e.fase !== 'sai') e.n += (e.alvo - e.n) * (1 - Math.exp(-e.taxa * dt));
    if (e.fase === 'fim' && e.n >= 0.995) { e.fase = 'sai'; e.sai = t + 700; }
    if ((e.fase === 'sai' && t >= e.sai) || (e.fase === 'seca' && e.n <= 0)) LIQ.est.delete(k);
  }
  document.querySelectorAll('.liq').forEach(l => {
    const e = LIQ.est.get(l.dataset.lk);
    if (e) liqPintar(l, e, t); else { l.parentElement?.classList.remove('liqd'); l.remove(); }
  });
  liqLigar();
}

function quadroHTML(q) {
  const rows = q.rows.slice(0, MAXQ), resto = q.rows.length - rows.length;
  const li = r => `<li class="${r.cls || ''}"><button type="button" ${r.at}><i class="d ${r.c || ''}"></i><span class="n">${esc(r.n)}</span>${r.ico ? `<span class="ico">${r.ico}</span>` : ''}${r.sinal ? `<span class="sinal">${esc(r.sinal)}</span>` : ''}${r.h ? `<span class="h ${r.hc || ''}">${esc(r.h)}</span>` : ''}</button></li>`;
  // enquanto o Faccia e o Kommo não respondem, a caixa vazia diz que está lendo; não afirma "nada" nem "tudo certo" antes da hora
  const lendo = !F && (FONTE_Q[q.k] || 'F') === 'F' && !q.rows.length;
  const st = lendo && q.st === 'ok' ? 'esp' : q.st === 'ok' && !q.n ? 'esp' : q.st;
  const vazio = lendo && !/^(Lendo|Conferindo)/.test(q.vazio) ? 'Lendo o Kommo e o Faccia…' : q.vazio;
  const n = q.n === '…' || lendo ? '…' : q.st === 'ok' && !q.n ? '0' : q.n;
  const de = q.de && q.n !== q.de ? `<small>/${q.de}</small>` : '';
  const onda = q.k === 'esp' && (q.st === 'red' || q.st === 'amb') ? `<i class="qonda${q.st === 'amb' ? ' onda-amb' : ''}" aria-hidden="true"></i>` : '';
  return `<div class="q glass q-${st}${q.k === 'radar' ? ' q-radar' : ''}${q.k === 'hoje' ? ' q-hoje' : ''}" data-q="${q.k}" data-lq="${esc(aba)}-${q.k}" data-fonte="${FONTE_Q[q.k] || 'F'}" data-cor="${COR_Q[st] || 'azul'}">${onda}<button type="button" class="qh" data-qa="${q.k}" aria-label="${esc(q.t)}: abrir a lista"><span class="qn">${n}${de}</span><span class="ql">${esc(q.l)}</span>${q.st === 'red' && !onda ? '<i class="pulsa" aria-hidden="true"></i>' : ''}${CHEV}</button><ul>${rows.length ? rows.map(li).join('') : `<li class="vazio">${esc(vazio)}</li>`}${resto > 0 ? `<li class="mais"><button type="button" data-qa="${q.k}">e mais ${resto}</button></li>` : ''}</ul></div>`;
}
// pulso do dia: quantas feitas e a linha do dia (8h às 19h) com cada coisa marcada no lugar em que aconteceu
function pulso(p, texto) {
  const ps = ehDono(p) ? D.pessoas.filter(x => ehEquipe(x)) : [p];
  const ts = ps.flatMap(x => lista(x));
  const fe = ts.filter(t => t.estado === 'feita').length, tot = ts.length, fr = tot ? fe / tot : 0;
  // sem nenhuma tarefa, o medidor de 0/0 e a linha do dia não dizem nada (Carlos, 24/12): só o texto, quando houver
  if (!tot) return texto && ehDono(p) ? `<section class="pdia glass"><div class="ptx">${texto}</div></section>` : '';
  const ini = 8 * 60, fim = 19 * 60, pos = m => Math.min(100, Math.max(0, (m - ini) / (fim - ini) * 100));
  const ev = ts.filter(t => t.raw.marcado_em && dia(t.raw.marcado_em) === D.hoje && t.estado !== 'aberta').map(t => `<i class="${t.estado === 'feita' ? 'g' : 'a'}" style="left:${pos(minLocal(t.raw.marcado_em)).toFixed(1)}%"></i>`).join('');
  const agora = D.data === D.hoje ? `<b class="agora" style="left:${pos(minLocal(new Date().toISOString())).toFixed(1)}%"></b>` : '';
  const C = 2 * Math.PI * 21;
  return `<section class="pdia glass"><div class="pring" role="img" aria-label="${fe} de ${tot} feitas"><svg viewBox="0 0 50 50"><circle cx="25" cy="25" r="21" class="pt"/>${fe ? `<circle cx="25" cy="25" r="21" class="pf" stroke-dasharray="${(fr * C).toFixed(1)} ${C.toFixed(1)}"/>` : ''}</svg><b>${fe}<small>/${tot}</small></b></div><div class="ptx">${texto}<div class="dline" aria-hidden="true"><span class="trilho">${ev}${agora}</span><span class="hs"><span>8h</span><span>12h</span><span>16h</span><span>19h</span></span></div></div></section>`;
}
const IA_MINI = `<button type="button" class="ia-mini glass" data-a="ia" aria-label="Pergunte à IA"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg><span>IA</span></button>`;
function telaHoje(p, cabeca) {
  return `${cabeca}${heroi(p)}<div class="quad">${ordQ(quadrosDe(p)).map(quadroHTML).join('')}</div>`;
}
function telaEquipe(p) {
  if (foco && foco.p === p.id) return telaFoco(p);
  const meu = p.id === D.eu.id;
  if (!['fazer', 'panorama', 'mais'].includes(vista)) vista = 'fazer';
  let h = `<div class="topo"><h1>${esc(meu ? (p.plano?.titulo || 'Bom dia, ' + p.nome) : p.nome)}</h1>${meu ? IA_MINI : ''}</div>`;
  if (!meu) h += `<p class="ver">Você está vendo a lista da ${esc(p.nome)} como ela vê. Só ela marca; você pode transferir a paciente para a outra lista.</p>`;
  const np = pendDe(p).filter(t => t.atraso >= 0).length;
  h += abasHTML(vista, [['fazer', 'Hoje'], ['panorama', `Panorama${np ? ` <span class="nb">${np}</span>` : ''}`], ['mais', 'Mais']], 'vista');
  if (vista === 'fazer') h += telaHoje(p, pulso(p, resumoTopo(p) || `<p class="rtopo">${esc(frase(p))}</p>`));
  if (vista === 'panorama') h += panorama(p);
  if (vista === 'mais') h += blocoMais(p);
  return h;
}

// folha do quadro: a lista inteira daquele quadro, por cima da tela. Fica aberta enquanto a pessoa marca, adia ou transfere;
// a gaveta, a ficha e a IA abrem por cima dela.
function desenharQuadro() {
  const el = $('qd'); if (!el) return;
  const p = D && pessoa(aba), q = quadro && p ? quadrosDe(p).find(x => x.k === quadro) : null;
  if (!q) {
    quadro = null;
    janelaFecha(el, () => { $('qdc').innerHTML = ''; });
    return;
  }
  const y = el.scrollTop;
  $('qdh').innerHTML = `${esc(q.t)}${q.vivo && F?.sinais?.em && hora(F.sinais.em) ? ` <span class="qd-em">Kommo às ${hora(F.sinais.em)}</span>` : ''}`;
  $('qdc').dataset.k = q.k;
  $('qdc').innerHTML = q.html();
  const nova = el.hidden;
  janelaAbre(el);
  el.scrollTop = nova ? 0 : y;
}
function abrirQuadro(k, alvo) {
  if (foco) foco = null;
  if (alvo) abertos.add(alvo);
  const novo = quadro !== k;
  quadro = k;
  if (novo && !$('qd').hidden) $('qd').scrollTop = 0;
  redesenhar();
  if (alvo) requestAnimationFrame(() => $('qd').querySelector(`.task[data-id="${alvo}"]`)?.scrollIntoView({ block: 'center' }));
}
function fecharQuadro() { quadro = null; desenharQuadro(); }
// os números do topo levam ao quadro em que aquilo mora
const QUADRO_DE = { atrasadas: 'atr', responder: 'esp', encerrar: 'hoje', recebidas: 'hoje', agora: 'hoje', hoje: 'hoje', semana: 'vem', confirmar: 'agenda', alerta: 'radar', avaliar: 'aval', equipe: 'equipe', meu: 'meu', clinica: 'clinica' };

function cartas() {
  const eq = D.pessoas.filter(p => ehEquipe(p));
  const fim = diaEncerrado();
  return `<div class="cartas">${eq.map(p => {
    const ts = lista(p);
    const fe = ts.filter(t => t.estado === 'feita').length, ad = ts.filter(t => t.estado === 'adiada').length, ab = ts.filter(aberta).length;
    const at = atrasadas(p).length, ob = ts.filter(t => t.obrig && t.estado !== 'feita').length;
    const ult = p.tarefas.map(t => t.marcado_em).filter(Boolean).sort().pop();
    const k = pendDe(p), ka = k.filter(t => t.atraso > 0).length;
    return `<a class="carta" href="#${p.id}"><b>${esc(p.nome)}</b><span>${ult ? 'última ação às ' + hora(ult) : 'nada marcado ainda'}</span>
      <div class="cn"><i class="g">${fe}<small>feitas</small></i><i class="a">${ad}<small>adiadas</small></i><i class="${fim && ab ? 'r' : ''}">${ab}<small>${fim ? 'esquecidas' : 'em aberto'}</small></i></div>
      <div class="cl">${at ? `<span class="r">${at} atrasada${at > 1 ? 's' : ''}</span>` : '<span>em dia</span>'}${ts.some(t => t.obrig) ? ` · <span class="${ob ? 'r' : 'g'}">${ob ? `dia não encerrado (${ob})` : 'obrigatórias feitas'}</span>` : ''}${F?.pendencias ? ` · Kommo ${k.length}${ka ? ` (<span class="r">${ka} atrasada${ka > 1 ? 's' : ''}</span>)` : ''}` : ''}</div></a>`;
  }).join('')}</div>`;
}
// ---------- resumo do fim do dia: só na aba do Carlos (Carlos, 10/12) ----------
function resumoDia() {
  const eq = D.pessoas.filter(p => ehEquipe(p));
  const fim = diaEncerrado();
  const blocos = eq.map(p => {
    const ts = lista(p);
    if (!ts.length) return `<div class="rs"><b>${esc(p.nome)}</b><p>Sem plano gravado.</p></div>`;
    const fe = ts.filter(t => t.estado === 'feita'), ad = ts.filter(t => t.estado === 'adiada'), ab = ts.filter(aberta);
    const ob = ts.filter(t => t.obrig && t.estado !== 'feita');
    const nomes = l => listaNomes(l.map(t => esc(t.n)), 6);
    let h = `<div class="rs"><b>${esc(p.nome)}</b><p>${fe.length} feita${fe.length === 1 ? '' : 's'}, ${ad.length} adiada${ad.length === 1 ? '' : 's'}, ${ab.length} ${fim ? (ab.length === 1 ? 'esquecida' : 'esquecidas') : 'em aberto'}. ${ob.length ? `<span class="r">Dia não encerrado: ${nomes(ob)}.</span>` : ts.some(t => t.obrig) ? 'Obrigatórias feitas.' : ''}</p>`;
    if (ad.length) h += `<ul>${ad.map(t => `<li>${esc(t.n)}<span class="mot">${esc(t.raw.motivo || '')}</span></li>`).join('')}</ul>`;
    if (fim && ab.length) h += `<p class="r">Ficaram sem marcar: ${nomes(ab)}.</p>`;
    const mu = ts.flatMap(t => t.aj.map(a => [t, a]));
    if (mu.length) h += `<p>Mudou ${mu.length === 1 ? '1 sugestão' : `${mu.length} sugestões`}:</p><ul>${mu.map(([t, a]) => `<li>${esc(t.n)}, ${hora(a.em)}: ${descAj(a)}<span class="mot">${esc(a.porque)}</span>${a.pendencia ? `<span class="pd">${a.aval === 'ok' ? 'você concordou' : a.aval === 'nao' ? 'você não concordou' : 'espera sua avaliação'}</span>` : ''}</li>`).join('')}</ul>`;
    return h + '</div>';
  });
  // pendências obrigatórias do próprio Carlos (ex.: fechar o caixa do Faccia), feitas por ele no Faccia
  const eu = pessoa(D.eu.id), minhas = eu ? lista(eu).filter(t => t.obrig) : [];
  if (minhas.length) blocos.unshift(`<div class="rs"><b>Você</b>${minhas.map(t => `<p>${t.estado === 'feita' ? `<span class="g">✓ ${esc(t.n)}, às ${hora(t.raw.marcado_em)}</span>` : `<span class="r">${esc(t.n)}: pendente. O dia não está encerrado.</span>`}</p>`).join('')}</div>`);
  const av = avisosFaccia();
  const ka = (F?.pendencias?.itens || []).filter(t => t.atraso >= 3 && !t.antiga).length;
  const extra = [av.length ? `${av.length} aviso${av.length > 1 ? 's' : ''} do Faccia hoje` : '', ka ? `${ka} pendência${ka > 1 ? 's' : ''} do Kommo parada${ka > 1 ? 's' : ''} há 3 dias ou mais` : ''].filter(Boolean).join(' · ');
  return `<details class="mais resumo" data-det="resumo"${fim || abertos.has('resumo') ? ' open' : ''}><summary><span><b>${fim ? 'Resumo do dia' : 'Resumo até agora'}</b><small>Só você vê</small></span><span class="chev">›</span></summary><div class="mais-c">${blocos.join('')}${extra ? `<p class="nota-f">${extra}.</p>` : ''}</div></details>`;
}
function feitoHoje() {
  const ev = D.pessoas.filter(p => ehEquipe(p)).flatMap(p => p.tarefas.filter(t => t.marcado_em).map(t => [t, p])).sort((a, b) => b[0].marcado_em.localeCompare(a[0].marcado_em));
  if (!ev.length) return '<p>Nada marcado ainda.</p>';
  return `<ol class="linha">${ev.map(([t, p]) => `<li class="ev-${t.estado}"><time>${hora(t.marcado_em)}</time><div><b>${esc(p.nome)} ${t.estado === 'feita' ? (t.marcado_por === KOMMO_POR ? 'fez (marcado pelo Kommo)' : 'fez') : 'adiou'}</b> ${esc(t.dados?.n || '')}${t.dados?.x ? ': ' + esc(t.dados.x.charAt(0).toLowerCase() + t.dados.x.slice(1)) : ''}${t.motivo ? `<span class="mot">${esc(t.motivo)}</span>` : ''}</div></li>`).join('')}</ol>`;
}
function telaCarlos(p) {
  if (foco && foco.p === p.id) return telaFoco(p);
  if (!['hoje', 'panorama'].includes(vistaC)) vistaC = 'hoje';
  const eq = D.pessoas.filter(x => ehEquipe(x));
  const al = eq.flatMap(x => atrasadas(x).map(t => [t, x]));
  const kv = (F?.pendencias?.itens || []).filter(t => t.atraso >= 3 && !t.antiga).length;
  const primeiro = al[0];
  const nav = (D.avaliar || []).length;
  let h = `<div class="topo"><h1>Equipe hoje</h1>${IA_MINI}</div>`;
  h += abasHTML(vistaC, [['hoje', `Hoje${nav ? ` <span class="nb">${nav}</span>` : ''}`], ['panorama', 'Panorama']], 'vista-c');
  if (vistaC === 'panorama') return h + mapaHtml() + copiasHtml() + panorama(p);
  const txt = `<p class="rtopo">${al.length ? `${al.length} ${al.length > 1 ? 'coisas atrasadas' : 'coisa atrasada'} na equipe.` : (kv || nav ? '' : 'A equipe está em dia.')}${nav ? ` <button type="button" class="rs-n" data-qa="aval">${nav} ${nav > 1 ? 'itens' : 'item'} para você avaliar</button>.` : ''}${kv ? ` <button type="button" class="rs-n r" data-qa="radar">${kv} pendência${kv > 1 ? 's' : ''} parada${kv > 1 ? 's' : ''} no Kommo</button>.` : ''}</p>`;
  h += pulso(p, txt);
  h += `<article class="hero ${al.length || kv ? 'urg' : 'feito'}"><span class="hero-k">${al.length || kv ? 'Em alerta' : 'Em dia'}</span><h3>${primeiro ? `${esc(primeiro[0].n)}, da ${esc(primeiro[1].nome)}` : kv ? 'Pendências paradas no Kommo' : 'Nada atrasado'}</h3><p class="hero-x">${primeiro ? esc(primeiro[0].x) + ' · ' + quando(primeiro[0].atraso) : kv ? 'Veja quem está esperando no Panorama.' : 'Quando algo atrasar, aparece aqui.'}</p><div class="hero-a">${primeiro ? `<a class="copy" href="#${primeiro[1].id}">Ver a lista da ${esc(primeiro[1].nome)}</a>` : kv ? `<button class="copy" data-vista-c="panorama">Ver no Panorama</button>` : ''}</div></article>`;
  return h + `<div class="quad">${ordQ(quadrosCarlos(p)).map(quadroHTML).join('')}</div>`;
}

// ---------- aviso ao vivo (Carlos, 11/12: "eu gostaria que ficasse um aviso no aplicativo") ----------
// Quando uma paciente escreve no Kommo e ninguém respondeu, uma faixa fica presa no alto da página com o tempo correndo
// até 15 minutos (em novembro, quem teve resposta em menos de 15 min respondeu de volta muito mais: 69% contra 39%).
// Some sozinha quando alguém responde no Kommo. Só para quem atende (Renata e Deise); o Carlos vê ao abrir a aba delas.
// Só lê o Kommo (os mesmos dados de "Responder agora"); nada é mudado lá.
// BEGIN prazo-resposta (28/12): o relógio da primeira resposta conta só no horário de atendimento (dia útil, Bahia).
// PRAZO_MIN é provisório (15 min) até o Carlos decidir; ele para na primeira resposta humana (quem tem created_by > 0).
// Fora do horário o relógio fica parado e volta às 9h do dia útil. Sem data nem hora fixa: só minutos de atendimento.
const PRAZO_MIN = 15, ATENDE_INI = 9, ATENDE_FIM = 19, FUSO_OFF = 3 * 3600e3;  // Bahia: UTC-3, sem horário de verão
const diaUtil = ms => { const w = new Date(ms - FUSO_OFF).getUTCDay(); return w > 0 && w < 6; };
// minutos de atendimento entre dois instantes (ms)
function minutosUteis(desdeMs, agoraMs = Date.now()) {
  if (!(agoraMs > desdeMs)) return 0;
  let total = 0;
  const d0 = new Date(desdeMs - FUSO_OFF); d0.setUTCHours(0, 0, 0, 0);
  for (let dia = d0.getTime(); dia <= agoraMs; dia += 864e5) {
    if (!diaUtil(dia + 12 * 36e5)) continue;
    const a = Math.max(dia + ATENDE_INI * 36e5 + FUSO_OFF, desdeMs), b = Math.min(dia + ATENDE_FIM * 36e5 + FUSO_OFF, agoraMs);
    if (b > a) total += b - a;
  }
  return Math.floor(total / 6e4);
}
// instante em que se completam `minutos` de atendimento contados a partir de desdeMs
function fimDoPrazo(desdeMs, minutos) {
  let t = desdeMs, falta = minutos * 6e4;
  for (let i = 0; i < 60 && falta > 0; i++) {
    const dia = new Date(t - FUSO_OFF); dia.setUTCHours(0, 0, 0, 0);
    const d = dia.getTime();
    if (!diaUtil(d + 12 * 36e5)) { t = d + 864e5 + ATENDE_INI * 36e5 + FUSO_OFF; continue; }
    const ini = d + ATENDE_INI * 36e5 + FUSO_OFF, fim = d + ATENDE_FIM * 36e5 + FUSO_OFF;
    if (t < ini) t = ini;
    if (t >= fim) { t = d + 864e5 + ATENDE_INI * 36e5 + FUSO_OFF; continue; }
    const cabe = Math.min(falta, fim - t);
    t += cabe; falta -= cabe;
  }
  return t;
}
// END prazo-resposta
const AVISO_MIN = PRAZO_MIN, AVISO_JANELA = 120;
let tituloBase = '';
// minutos de atendimento desde a mensagem da paciente (o relógio para fora do horário)
const minDesdeUteis = x => { const t = Date.parse(x.desde || ''); return Number.isFinite(t) ? minutosUteis(t) : minDesde(x); };
const minDesde = x => { const t = Date.parse(x.desde || ''); return Number.isFinite(t) ? Math.max(0, Math.floor((Date.now() - t) / 6e4)) : (x.minutos ?? (x.horas || 0) * 60); };
function avisoDe(p) {
  if (!p || ehDono(p) || !F?.sinais) return null;
  const it = esperandoDe(p).map(x => ({ x, m: minDesdeUteis(x) })).filter(o => o.m < AVISO_JANELA);
  if (!it.length) return null;
  // primeiro quem ainda está dentro dos 15 minutos (o mais perto de estourar); se ninguém, quem espera há mais tempo
  const dentro = it.filter(o => o.m < AVISO_MIN).sort((a, b) => b.m - a.m), fora = it.filter(o => o.m >= AVISO_MIN).sort((a, b) => b.m - a.m);
  return { ...(dentro[0] || fora[0]), n: it.length };
}
function desenharAviso() {
  const el = $('avv'); if (!el || !D) return;
  const a = avisoDe(pessoa(aba));
  document.body.classList.toggle('comaviso', !!a);
  if (tituloBase) document.title = a ? `(${a.n}) ${tituloBase}` : tituloBase;
  if (!a) { el.classList.remove('on'); el.hidden = true; el.innerHTML = ''; return; }
  const atras = a.m >= AVISO_MIN, C = 2 * Math.PI * 15, fr = Math.min(1, Math.max(a.m, 0.4) / AVISO_MIN);
  const limite = fimDoPrazo(Date.parse(a.x.desde || ''), AVISO_MIN);
  const ate = Number.isFinite(limite) ? hora(new Date(limite).toISOString()) : '';
  const dois = (l, c) => `<span class="avv-l">${l}</span><span class="avv-s">${c}</span>`; // frase inteira e a curta, para telas estreitas
  const sub = atras ? dois(`Sem resposta há ${a.m} min`, 'Sem resposta') : ate ? dois(`Responda até as ${ate}`, `Até as ${ate}`) : dois(`Responda em até ${AVISO_MIN} min`, `Em até ${AVISO_MIN} min`);
  const mais = a.n > 1 ? ` <i class="avv-n" aria-label="e mais ${a.n - 1} esperando">+${a.n - 1}</i>` : '';
  const kommo = a.x.id ? `<a class="avv-k" href="${KOMMO_URL}/leads/detail/${encodeURIComponent(a.x.id)}" target="_blank" rel="noopener">Responder</a>` : '';
  el.className = `avv${atras ? ' atras' : ''}`;
  el.innerHTML = `<button type="button" class="avv-c" data-a="aviso-ver" aria-label="${esc(a.x.nome)} escreveu ${a.m < 1 ? 'agora' : `há ${a.m} min`}. Ver quem espera resposta"><span class="avv-r" aria-hidden="true"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" class="avv-t"/><circle cx="18" cy="18" r="15" class="avv-p" stroke-dasharray="${(fr * C).toFixed(1)} ${C.toFixed(1)}"/></svg><b>${a.m}<small>min</small></b></span><span class="avv-x"><b><span class="avv-nm">${esc(nomeCurto(a.x.nome))}</span>${mais}</b><span>${sub}</span></span></button>${kommo}`;
  if (el.hidden) { el.hidden = false; requestAnimationFrame(() => el.classList.add('on')); } else el.classList.add('on');
}
setInterval(() => { if (document.visibilityState === 'visible') desenharAviso(); }, 20 * 1000);

// ---------- banner das pacientes esperando (Carlos, 22/12): aparece de tempos em tempos, fica uns segundos e se recolhe ----------
// Usa a mesma lista de "Esperando" (esperandoDe), sem regra paralela. Não aparece com folha, ficha, gaveta ou campo aberto,
// e não volta antes de 10 min. "Agora não" pausa por 1 hora. Quem lê a tela recebe o aviso uma vez, não a cada volta.
const PACB_MOSTRA = 9e3, PACB_CICLO = 10 * 6e4, PACB_TROCA = 4.5e3, PACB_PAUSA = 6e4 * 60;
const PACB_FRASES = [
  n => `${n} escreveu há {t}. Que tal um oi?`,
  n => `${n} escreveu há {t}. Uma palavrinha e a conversa anda.`,
  n => `${n} escreveu há {t}. Um oi cai bem agora.`,
  n => `Tem recado de ${n} há {t}. Vamos lá?`,
];
let pacbUltimo = 0, pacbLista = [], pacbI = 0, pacbTimer = null, pacbTroca = null, pacbAnunciado = '', pacbFrase = 0;
function pacbAbrirFicha(it) { pacbFechar(); if (!$('hist').hidden) fecharHist(); if (it.x.id) abrirHist(it.x.id, nomeBonito(it.x.nome), true, it.x); else { if (!['fazer', 'hoje'].includes(souDono() && aba === D.eu.id ? vistaC : vista)) { vista = 'fazer'; vistaC = 'hoje'; } abrirQuadro('esp'); } }
const pacbPausado = () => Number(localStorage.getItem('pacb-pausa') || 0) > Date.now();
const pacbTempo = m => m < 60 ? `${Math.max(1, m)} min` : `${Math.floor(m / 60)} ${Math.floor(m / 60) === 1 ? 'hora' : 'horas'}`;
function pacbItens() {
  const p = pessoa(aba);
  if (!p || ehDono(p) || !F?.sinais || !D || document.querySelector('.sk-t')) return [];  // nada antes de a página carregar (o líquido ainda corre)
  return esperandoDe(p).filter(x => x.nome).map(x => ({ x, m: minDesde(x) })).sort((a, b) => b.m - a.m);
}
function pacbOcupado() {
  const ativo = document.activeElement;
  return ['iaf', 'folha', 'hist', 'gav', 'qd', 'veu', 'avv'].some(id => $(id) && !$(id).hidden) ||  // o aviso de cima ("Responda em até 15 min") tem a vez mudando || adiando || mandando || desfazendo || foco ||
    (ativo && (/^(INPUT|TEXTAREA|SELECT)$/.test(ativo.tagName) || ativo.isContentEditable)) || document.visibilityState !== 'visible';
}
function pacbFechar() {
  if (document.querySelector('.pacb-c.segurando')) { clearTimeout(pacbTimer); pacbTimer = setTimeout(pacbFechar, 700); return; } // quem segura não perde o aviso
  clearInterval(pacbTroca); clearTimeout(pacbTimer); pacbTroca = pacbTimer = null;
  const el = $('pacb'); if (!el || el.hidden) return;
  el.classList.remove('on'); setTimeout(() => { if (!el.classList.contains('on')) el.hidden = true; }, 380);
}
function pacbMostrar(i) {
  const el = $('pacb'); const it = pacbLista[i % pacbLista.length]; if (!el || !it) return;
  const nome = nomeBonito(it.x.nome), frase = PACB_FRASES[pacbFrase % PACB_FRASES.length](esc(nome)).replace('{t}', esc(pacbTempo(it.m)));
  const chave = pacbLista.map(o => `${o.x.nome}|${pacbTempo(o.m)}`).join(';');
  el.setAttribute('aria-live', chave !== pacbAnunciado ? 'polite' : 'off'); pacbAnunciado = chave;
  el.innerHTML = `<div class="pacb-in"><button type="button" class="pacb-c" aria-label="Segure para abrir a ficha de ${esc(nome)}"><span class="seg-f" aria-hidden="true"></span><span class="pacb-f" aria-hidden="true">🌷</span><span class="pacb-t">${frase}</span></button><button type="button" class="pacb-x" data-a="pacb-agora">Agora não</button></div>`;
  ligarSegurar(el.querySelector('.pacb-c'), () => pacbAbrirFicha(it), () => toast('Segure um pouco para abrir a ficha.'));
  if (el.hidden) { el.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on'))); } else el.classList.add('on');
}
function pacbVerificar() {
  const lista = pacbItens();
  if (!lista.length) { pacbLista = []; pacbFechar(); return; }
  if (pacbTimer || pacbPausado() || pacbOcupado() || Date.now() - pacbUltimo < PACB_CICLO) return;
  pacbUltimo = Date.now(); pacbLista = lista; pacbI = 0; pacbFrase = Math.floor(Math.random() * PACB_FRASES.length);
  pacbMostrar(0);
  if (lista.length > 1) pacbTroca = setInterval(() => { pacbI++; pacbMostrar(pacbI); }, PACB_TROCA);
  pacbTimer = setTimeout(pacbFechar, PACB_MOSTRA * (lista.length > 1 ? 1.5 : 1));
}
setInterval(pacbVerificar, 15 * 1000);

// Aviso de falha para a equipe (29/12): uma linha gentil quando o Kommo, o Faccia, a IA ou a transcrição está fora.
// O texto vem do servidor (fontes.linhaEquipe). O aviso técnico vai só para o Carlos, no celular dele.
function avisoEquipeHTML() {
  return F?.linhaEquipe ? `<p class="saude-av" role="status">${esc(F.linhaEquipe)}</p>` : '';
}

function render() {
  if (adiaRedesenho()) return;
  const p = pessoa(aba);
  if (!p) return;
  $('app').innerHTML = avisoEquipeHTML() + (ehDono(p) ? telaCarlos(p) : telaEquipe(p));
  $('dia').innerHTML = `${esc(dataLonga(D.data))}${souDono() ? ` <span class="vapp" title="Versão do aplicativo"><i>· </i>v${VERSAO}</span>` : ''}`;
  tituloBase = document.title = `Plano do dia · ${p.nome}`;
  if (souDono()) {
    $('nav').hidden = false;
    document.body.classList.add('comnav');
    const ordem = [...D.pessoas.filter(x => ehEquipe(x)), ...D.pessoas.filter(x => ehDono(x))];
    $('nav').innerHTML = ordem.map(x => {
      let s;
      if (ehEquipe(x)) { const f = faltam(x).length, a = atrasadas(x).length, sr = esperandoDe(x).length, kh = kommoHoje(x).length; s = a ? `<span class="bad sos">${a} atrasada${a > 1 ? 's' : ''}</span>` : !f && sr ? `<span class="bad sos">${sr} esperando</span>` : !f && kh ? `<span class="bad">${kh} no Kommo</span>` : semPlano(x) ? '<span class="bad">sem plano</span>' : !f && !kommoLido() ? '<span class="bad">plano feito</span>' : `<span class="bad${f ? '' : ' ok'}">${f ? f + ' a fazer' : 'tudo em dia'}</span>`; }
      else { const a = D.pessoas.reduce((n, y) => n + (ehEquipe(y) ? atrasadas(y).length : 0), 0); const nf = (D.avaliar || []).length; s = a ? `<span class="bad sos">${a} em alerta</span>` : nf ? `<span class="bad">${nf} a avaliar</span>` : `<span class="bad vivo">ao vivo</span>`; }
      return `<a href="#${x.id}" class="${x.id === aba ? 'on' : ''}"><b>${esc(x.nome)}</b>${s}</a>`;
    }).join('');
    navLente();
  }
  liqSync();
  desenharQuadro();
  renderGaveta();
  desenharAviso();
  ligarSegurarTodos();
  document.body.classList.toggle('focando', !!foco);
  if (mudando && !adiando) { const i = $(mudCampo === 'm' && !mudValor ? 'mudm' : 'mudp'); if (i && document.activeElement !== i && !document.activeElement?.closest?.('.mudarf')) i.focus({ preventScroll: true }); }
  if (mandando) { const i = $('mandp'); if (i && document.activeElement !== i && !mandPorque) i.focus({ preventScroll: true }); }
  if (adiando) { const i = $('mot'); if (i && document.activeElement !== i) { i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); } }
}
const redesenhar = () => { const y = rolY(); render(); rolar(y); };
// Trocar de aba ou de pessoa (Carlos, 28/12): o mesmo fade das janelas, nos dois desenhos. A tela nova entra na hora, já na
// altura e na rolagem certas; a antiga fica por cima, parada onde estava, e uma se dissolve na outra. As opacidades somam
// sempre 1 (plus-lighter, em app.css), então o que é igual nas duas não pisca. Troca no meio de outra parte de onde estava.
const FADE_ABA = { duration: 260, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' };  // igual a --fade-abre
let telaSai = [], telaEntra = null;
function trocaTela(fn) {
  const app = $('app');
  if (menosMov.matches || /gota-/.test(app.className)) return fn();  // durante a entrada, a gota cuida da tela
  const y = rolY(), z = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--z')) || 1, antigos = [...app.childNodes], op = +getComputedStyle(app).opacity;
  const anims = app.getAnimations({ subtree: true }).filter(a => a !== telaEntra).map(a => [a.effect.target, a.effect.pseudoElement, a.animationName, a.currentTime]);
  const rolados = [...app.querySelectorAll('.mapa-tab-w,.ia-ex')].map(e => [e, e.scrollLeft]);
  fn();
  if (!antigos.length || antigos[0].isConnected) return;  // nada mudou (redesenho adiado)
  const sai = document.createElement('div');
  sai.className = 'tela-sai'; sai.inert = true; sai.setAttribute('aria-hidden', 'true');
  sai.append(...antigos);
  sai.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
  sai.style.top = `${(rolY() - y) / z}px`;
  let caixa = document.querySelector('.telas-saem');
  if (!caixa) { caixa = document.createElement('div'); caixa.className = 'telas-saem'; caixa.append(document.createElement('div')); app.before(caixa); }
  // a antiga aparece só até o fim da tela visível ou da página nova: não estica a rolagem
  const r = app.getBoundingClientRect();
  caixa.firstChild.style.height = `${Math.max(r.height, innerHeight - r.top) / z}px`;
  caixa.firstChild.append(sai);
  // o que pulsa continua do ponto em que estava, parado
  for (const a of sai.getAnimations({ subtree: true })) { const v = anims.find(x => x[0] === a.effect.target && x[1] === a.effect.pseudoElement && x[2] === a.animationName); if (v) a.currentTime = v[3]; a.pause(); }
  rolados.forEach(([e, x]) => { e.scrollLeft = x; });
  telaSai.push({ el: sai, op });
  if (telaSai.length > 3) telaSai.shift().el.remove();
  for (const t of telaSai) { if (t.an) { t.op = +getComputedStyle(t.el).opacity; t.an.cancel(); } t.an = t.el.animate({ opacity: [t.op, 0] }, FADE_ABA); }
  telaEntra?.cancel();
  const entra = telaEntra = app.animate({ opacity: [0, 1] }, FADE_ABA);
  entra.onfinish = () => { entra.cancel(); telaEntra = null; telaSai = []; caixa.remove(); };
}

// ---------- gaveta lateral (item 5, 10/12): adiar, mudar, desfazer e "por que mudou" abrem por cima da lista ----------
// O formulário é o mesmo de antes (mesmas regras e campos); só deixa de empurrar a lista. A lista fica atrás, no lugar.
function gavetaHTML() {
  const id = adiando || mudando || desfazendo || mandando || vendoAj;
  if (!id || !D) return '';
  const [t, p] = acharV(id);
  if (!t) return '';
  let tit, corpo, fechar;
  if (adiando === id) { tit = { adiar: 'Adiar', reagendar: 'Reagendar', nota: 'Criar nota' }[modoAdiar]; corpo = formAdiar(t, p); fechar = 'cancelar'; }
  else if (mudando === id) { tit = 'Mudar a sugestão'; corpo = formMudar(t); fechar = 'mudar-cancelar'; }
  else if (desfazendo === id) { tit = 'Desfazer'; corpo = formDesfazer(t, p); fechar = 'desfazer-cancelar'; }
  else if (mandando === id) { tit = `Transferir para a ${QUEM[mandPara || destinos(p)[0]] || '…'}`; corpo = formMandar(t, p); fechar = 'mandar-cancelar'; }
  else { tit = 'Por que mudou'; corpo = ajustesDetalhe(t); fechar = 'aj-fechar'; }
  return `<div class="task gv" data-id="${id}"><div class="fh"><h2 id="gvh">${tit}</h2><button class="link" data-a="${fechar}">Fechar</button></div><div class="gv-n"><b>${esc(t.n)}</b>${t.x ? `<span>${esc(t.x)}</span>` : ''}</div>${corpo}</div>`;
}
function renderGaveta() {
  const g = $('gav'), h = gavetaHTML();
  if (h) {
    g.innerHTML = h;
    const nova = g.hidden;
    janelaAbre(g);
    if (nova) g.scrollTop = 0;
  } else janelaFecha(g, () => { g.innerHTML = ''; });
}
function fecharGaveta() {
  adiando = mudando = desfazendo = vendoAj = mandando = null; mandPorque = ''; motivo = ''; mudValor = ''; mudPorque = ''; desPorque = '';
  redesenhar();
}

function telaSemChave(msg, colar) {
  // App da Tela de Início sem a chave: colar o link pessoal uma vez e ele fica guardado neste aparelho
  $('app').innerHTML = `<h1>Plano do dia</h1><p class="sub">${esc(msg)}</p>${colar ? `<form class="colar" id="colar"><label for="lk">Cole aqui o seu link pessoal</label><input id="lk" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://phdcar.github.io/kf/?k=…"><button class="copy" type="submit">Entrar</button><p class="d" id="lk-e" hidden>Esse não parece o link pessoal. Confira e cole de novo.</p></form>` : ''}`;
  $('dia').innerHTML = `Clínica KF <span class="vapp" title="Versão do aplicativo"><i>· </i>v${VERSAO}</span>`;
}

document.addEventListener('submit', e => {
  if (e.target.id !== 'colar') return;
  e.preventDefault();
  const v = $('lk').value.trim(), m = v.match(/[?&]k=([^&#\s]+)/), k = m ? decodeURIComponent(m[1]) : /^[\w-]{8,}$/.test(v) ? v : '';
  if (!k) { $('lk-e').hidden = false; return; }
  try { localStorage.setItem('kf-plano-chave', k); } catch (x) {}
  location.replace(`${location.pathname}?k=${encodeURIComponent(k)}`);
});

// ---------- carga e atualização ----------
async function carregar(silencioso) {
  if (!chave) { telaSemChave('Abra pelo seu link pessoal. Se você não tem o link, peça ao Carlos.', true); return; }
  if (ocupado) return;
  try {
    const novo = await rpc('tarefas_abrir', { p_chave: chave });
    if (ocupado) return;
    const primeira = !D, virou = D && novo.hoje !== D.hoje;
    const mudou = !primeira && !virou ? novidades(D, novo) : null;
    D = novo;
    if (primeira) liqFim('D');
    ultimaCarga = Date.now();
    $('live').hidden = false; $('live').classList.remove('off'); $('live').lastChild.textContent = `ao vivo · ${hora(novo.agora)}`;
    $('live').title = `Atualiza sozinha a cada ${CFG.atualizarSegundos} segundos. Última leitura às ${hora(novo.agora)}.`;
    escolherAba();
    if (primeira) { gotaIntro(() => { render(); restaurarTela(); }); carregarFontes(); return; }
    if (virou) { abertos.clear(); vista = 'fazer'; vistaC = 'hoje'; quadro = null; adiando = mudando = desfazendo = vendoAj = mandando = null; foco = null; render(); rolar(0); carregarFontes(); toast('Começou um novo dia. A lista já é a de hoje.'); return; }
    // Com um formulário aberto (adiar, mudar, desfazer) os dados novos já ficam guardados e aparecem quando ele fechar.
    if (formAberto()) return;
    if (mudou && mudou.n) { redesenhar(); destacar(mudou.ids); if (mudou.msg) toast(mudou.msg); }
  } catch (e) {
    if (e.negado) { try { localStorage.removeItem('kf-plano-chave'); } catch (x) {} telaSemChave('Este link não vale mais. Peça um novo ao Carlos.', true); return; }
    $('live').hidden = false; $('live').classList.add('off'); $('live').lastChild.textContent = 'sem conexão';
    if (!D) { liqFim('D', true); LIQ.lida.D = false; telaSemChave('Sem conexão com a internet. Tente de novo em instantes.'); }
    else if (!silencioso) toast('Sem conexão. Tentando de novo…');
  }
}
const formAberto = () => !!(adiando || mudando || desfazendo || reprovando || mandando);
// O que mudou desde a última leitura, feito por outra pessoa (ou pelo Claude ao gravar o plano).
const assinatura = t => `${t.estado}|${t.marcado_em || ''}|${(t.ajustes || []).length}|${(t.ajustes || []).map(a => a.aval || '').join('')}|${t.nota || ''}|${JSON.stringify(t.dados).length}`;
function novidades(velho, novo) {
  const antes = new Map();
  for (const p of velho.pessoas) for (const t of p.tarefas) antes.set(t.id, assinatura(t));
  const ids = [], feitos = {}, adiados = {};
  let peloKommo = 0;
  let chegaram = 0; const recebeu = {};
  for (const p of novo.pessoas) for (const t of p.tarefas) {
    const a = antes.get(t.id);
    if (a === assinatura(t)) continue;
    ids.push(t.id);
    if (a === undefined) { if (p.id === novo.eu.id) { const m = [...(t.ajustes || [])].reverse().find(x => x.campo === 'pessoa'); if (m && m.para === p.id) recebeu[m.quem] = (recebeu[m.quem] || 0) + 1; else chegaram++; } continue; }
    if (t.marcado_por && t.marcado_por !== novo.eu.nome && a.split('|')[1] !== (t.marcado_em || '')) {
      const quem = t.marcado_por;
      if (quem === KOMMO_POR) { if (t.estado === 'feita' && (ehDono(novo.eu) || p.id === novo.eu.id)) peloKommo++; continue; }
      if (t.estado === 'feita') feitos[quem] = (feitos[quem] || 0) + 1;
      if (t.estado === 'adiada') adiados[quem] = (adiados[quem] || 0) + 1;
    }
  }
  const sumiram = [...antes.keys()].filter(id => !novo.pessoas.some(p => p.tarefas.some(t => t.id === id))).length;
  const partes = [];
  if (ehDono(novo.eu)) {
    for (const [q, n] of Object.entries(feitos)) partes.push(`${q} fez ${n}`);
    for (const [q, n] of Object.entries(adiados)) partes.push(`${q} adiou ${n}`);
    const av = (novo.avaliar || []).length - (velho.avaliar || []).length;
    if (av > 0) partes.push(`${av} ${av > 1 ? 'mudanças novas' : 'mudança nova'} para avaliar`);
  }
  if (!ehDono(novo.eu)) {
    const avs = new Map(); for (const p of velho.pessoas) for (const t of p.tarefas) for (const a of t.ajustes || []) avs.set(a.id, a.aval || '');
    const nv = novo.pessoas.flatMap(p => p.tarefas).flatMap(t => t.ajustes || []).filter(a => a.aval && avs.has(a.id) && avs.get(a.id) !== a.aval);
    if (nv.length) partes.push(nv.some(a => a.aval === 'nao') ? 'o Carlos não concordou com uma mudança sua (veja no cartão)' : `o Carlos concordou com ${nv.length > 1 ? nv.length + ' mudanças suas' : 'uma mudança sua'}`);
  }
  if (peloKommo) partes.push(peloKommo === 1 ? 'o Kommo marcou 1 como feita (a mensagem saiu)' : `o Kommo marcou ${peloKommo} como feitas (as mensagens saíram)`);
  for (const [q, n] of Object.entries(recebeu)) partes.push(`${q} transferiu ${n === 1 ? '1 paciente' : n + ' pacientes'} para você (veja em Recebidas)`);
  if (ehDono(novo.eu)) { const ja = new Set((velho.mandadas || []).map(x => x.id)); const nm = (novo.mandadas || []).filter(x => !ja.has(x.id)); for (const x of nm) partes.push(`${x.quem} transferiu ${x.n || 'uma paciente'} para a ${QUEM[x.para] || x.para}`); }
  if (chegaram) partes.push(`${chegaram === 1 ? 'Chegou 1 tarefa nova' : `Chegaram ${chegaram} tarefas novas`}`);
  const n = ids.length + sumiram + ((novo.avaliar || []).length !== (velho.avaliar || []).length ? 1 : 0);
  return { n, ids, msg: partes.length ? `Atualizado: ${partes.join(' · ')}.` : '' };
}
function destacar(ids) {
  for (const id of ids) document.querySelector(`.task[data-id="${id}"]`)?.classList.add('novo');
  setTimeout(() => { for (const el of document.querySelectorAll('.task.novo')) el.classList.remove('novo'); }, 6000);
}

// ---------- código novo chega sozinho ----------
// A cada 3 minutos (e ao voltar para a página) confere version.json. Se mudou e ninguém está no meio de
// um formulário, guarda a tela (aba, seção, rolagem, cartões abertos) e abre a versão nova no mesmo lugar.
const TELA = 'kf-plano-tela';
function guardarTela() {
  try { sessionStorage.setItem(TELA, JSON.stringify({ aba, vista, vistaC, pv, y: rolY(), abertos: [...abertos], em: Date.now() })); } catch (e) {}
}
function restaurarTela() {
  let s = null;
  try { s = JSON.parse(sessionStorage.getItem(TELA)); sessionStorage.removeItem(TELA); } catch (e) {}
  if (!s || Date.now() - s.em > 60000) return;
  vista = s.vista || vista; vistaC = s.vistaC || vistaC; pv = s.pv || pv;
  for (const a of s.abertos || []) abertos.add(a);
  render(); rolar(s.y || 0);
}
let versaoNova = false;
async function conferirVersao() {
  if (!D) return;
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    const j = await r.json();
    if (Number(j.v) > VERSAO) versaoNova = true;
  } catch (e) { return; }
  if (!versaoNova || segurando() || formAberto() || ocupado || algumaFolha() || reco) return;
  guardarTela();
  const u = new URL(location.href); u.searchParams.set('r', Date.now());
  location.replace(u.href);
}
setInterval(() => { if (document.visibilityState === 'visible') conferirVersao(); }, 3 * 60 * 1000);

function escolherAba() {
  const h = location.hash.slice(1);
  aba = souDono() && pessoa(h) ? h : D.eu.id;
}
// nomes vindos do Faccia e do Kommo sempre com a inicial maiúscula
function arrumarNomes(f) {
  if (!f) return f;
  for (const a of f.agenda?.itens || f.agenda?.consultas || []) if (a && a.p && a.p !== 'Reserva') a.p = nomeBonito(a.p);
  for (const t of f.pendencias?.itens || []) if (t.lead?.nome) t.lead.nome = nomeBonito(t.lead.nome);
  for (const k of ['semRetorno', 'aguardando', 'semPasso']) for (const x of f.sinais?.[k] || []) if (x.nome && x.nome !== 'Contato sem nome') x.nome = nomeBonito(x.nome.replace(/^autolead:\s*/i, ''));
  // v50 (Carlos 15/12): o mesmo lead aparecia duas vezes na lista "Sem próximo passo"; some a repetição
  if (f.sinais?.semPasso) { const vistos = new Set(); f.sinais.semPasso = f.sinais.semPasso.filter(x => { const c = x.id ?? `${x.nome}|${x.etapa}`; if (vistos.has(c)) return false; vistos.add(c); return true; }); }
  return f;
}
async function carregarFontes() {
  if (!chave || !D) return;
  const antes = F?.sinais ? new Set(esperandoIds()) : null;
  try { F = arrumarNomes(await funcao({ acao: 'fontes' })); fontesEm = Date.now(); liqFim('F'); }
  catch (e) { liqFim('F', true); if (!F) F = { agendaErro: 'Não consegui ler a agenda do Faccia agora.', pendenciasErro: 'Não consegui ler as pendências do Kommo agora.' }; }
  if (!formAberto()) redesenhar();
  if (F?.sinais?.feitos > 0) carregar(true);  // o Kommo acabou de marcar tarefas: traz já, sem esperar
  // mensagem nova no Kommo para quem está com a página aberta: aviso curto com o nome
  if (antes && F?.sinais) { const p = pessoa(aba), novos = p ? esperandoDe(p).filter(x => !antes.has(chaveEsp(x))) : []; if (novos.length && !formAberto() && !avisoDe(p)) toast(novos.length === 1 ? `Mensagem nova: ${novos[0].nome}. Veja em Responder agora.` : `${novos.length} mensagens novas no Kommo. Veja em Responder agora.`); }
}
const chaveEsp = x => `${x.id || x.nome}`;
const esperandoIds = () => { const p = pessoa(aba); return p ? esperandoDe(p).map(chaveEsp) : []; };
addEventListener('hashchange', () => { if (!D) return; quadro = null; if (!$('hist').hidden) fecharHist(); if (!$('iaf').hidden) fecharIA(); if (!$('folha').hidden) fecharFolha(); escolherAba(); abertos.clear(); adiando = null; mudando = null; desfazendo = null; mandando = null; vendoAj = null; foco = null; vista = 'fazer'; trocaTela(() => { render(); rolar(0); }); });
// ---------- barra das abas em vidro (v36): a lente escorrega até a aba escolhida, estica no caminho e volta como gota;
// dá para segurar e arrastar o dedo pela barra (a lente vai junto e cresce, como no iOS 26). A luz segue o dedo ou o mouse.
const lente = document.createElement('i');
lente.className = 'lente'; lente.setAttribute('aria-hidden', 'true');
let lenteX = null, lenteAnim = null, arrasto = null;
const menosMov = matchMedia('(prefers-reduced-motion: reduce)');
function lenteAlvo() { const a = $('nav').querySelector('a.on'); return a ? { x: a.offsetLeft, w: a.offsetWidth, h: a.offsetHeight, y: a.offsetTop } : null; }
function lentePor(x, w, h, y, esc = '') { lente.style.width = `${w}px`; lente.style.height = `${h}px`; lente.style.top = `${y}px`; lente.style.transform = `translate3d(${x}px,0,0)${esc}`; }
function navLente() {
  const nav = $('nav');
  nav.prepend(lente);
  if (arrasto) return;
  const a = lenteAlvo();
  if (!a) { lente.hidden = true; return; }
  lente.hidden = false;
  if (lenteX === null || Math.abs(lenteX - a.x) < 1 || menosMov.matches) { lenteAnim?.cancel(); lentePor(a.x, a.w, a.h, a.y); lenteX = a.x; return; }
  escorregar(lenteX, a);
}
function escorregar(de, a) {
  const para = a.x, dist = Math.abs(para - de), estica = Math.min(1 + dist / a.w * 0.22, 1.32), meio = de + (para - de) * 0.55;
  lenteAnim?.cancel();
  lentePor(para, a.w, a.h, a.y);
  lenteX = para;
  lenteAnim = lente.animate([
    { transform: `translate3d(${de}px,0,0) scale(1,1)`, easing: 'cubic-bezier(.45,0,.55,1)' },
    { transform: `translate3d(${meio}px,0,0) scale(${estica},${2 - estica})`, offset: .45, easing: 'cubic-bezier(.16,1,.3,1)' },
    { transform: `translate3d(${para}px,0,0) scale(.96,1.04)`, offset: .8, easing: 'ease-out' },
    { transform: `translate3d(${para}px,0,0) scale(1,1)` }
  ], { duration: 560 });
  lente.classList.remove('brilha'); void lente.offsetWidth; lente.classList.add('brilha');
}
function navLuz(e) {
  const nav = $('nav'), r = nav.getBoundingClientRect();
  nav.style.setProperty('--lx', `${((e.clientX - r.left) / r.width * 100).toFixed(1)}%`);
  nav.style.setProperty('--ly', `${((e.clientY - r.top) / r.height * 100).toFixed(1)}%`);
}
(() => {
  const nav = $('nav'); if (!nav) return;
  const abaEm = x => [...nav.querySelectorAll('a')].find(a => { const r = a.getBoundingClientRect(); return x >= r.left && x <= r.right; });
  nav.addEventListener('pointermove', e => {
    navLuz(e); nav.classList.add('luz');
    if (!arrasto) return;
    const dx = e.clientX - arrasto.x0;
    if (!arrasto.mexeu && Math.abs(dx) < 6) return;
    arrasto.mexeu = true;
    const a = arrasto.a, max = nav.clientWidth - a.w - a.x0min;
    const x = Math.max(a.x0min, Math.min(max, arrasto.l0 + dx));
    lenteAnim?.cancel(); lentePor(x, a.w, a.h, a.y, ' scale(1.1,1.12)'); lenteX = x;
    const sob = abaEm(e.clientX); nav.querySelectorAll('a').forEach(b => b.classList.toggle('sob', b === sob));
  });
  nav.addEventListener('pointerdown', e => {
    if (e.button || !lenteAlvo()) return;
    navLuz(e); nav.classList.add('luz', 'tocando');
    const a = lenteAlvo(), first = nav.querySelector('a');
    arrasto = { x0: e.clientX, l0: lenteX ?? a.x, a: { ...a, x0min: first.offsetLeft }, mexeu: false };
    const sob = abaEm(e.clientX);
    if (sob && !sob.classList.contains('on')) { arrasto.toque = sob; }
    lente.classList.add('pega');
    try { nav.setPointerCapture(e.pointerId); } catch (_) {}
  });
  const soltar = e => {
    if (!arrasto) return;
    const ar = arrasto; arrasto = null;
    nav.classList.remove('tocando'); lente.classList.remove('pega');
    if (e.pointerType !== 'mouse') setTimeout(() => nav.classList.remove('luz'), 700);
    nav.querySelectorAll('a.sob').forEach(b => b.classList.remove('sob'));
    const alvo = e.type === 'pointercancel' ? null : abaEm(e.clientX);
    if (ar.mexeu) { nav.dataset.semClique = '1'; setTimeout(() => delete nav.dataset.semClique, 50); }
    if (alvo && !alvo.classList.contains('on')) { location.hash = alvo.getAttribute('href'); return; }
    const a = lenteAlvo(); if (a) escorregar(lenteX ?? a.x, a);
  };
  nav.addEventListener('dragstart', e => e.preventDefault());
  nav.addEventListener('pointerup', soltar); nav.addEventListener('pointercancel', soltar);
  nav.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') nav.classList.remove('luz'); });
  nav.addEventListener('click', e => { if (nav.dataset.semClique) { e.preventDefault(); e.stopPropagation(); } }, true);
  addEventListener('resize', () => { lenteX = null; if (!nav.hidden) navLente(); });
})();

// barra das abas presa ao pé da tela (v35): no iPhone, o Safari às vezes deixa a área visível fora do lugar
// (barra de endereço encolhendo, teclado que fechou) e a barra "anda" com a rolagem. Corrige com a área visível real.
// Com o teclado aberto, a barra sai da frente; com zoom de pinça, não mexe.
(() => {
  const vv = window.visualViewport; if (!vv) return;
  let pend = 0;
  const ajustar = () => {
    pend = 0;
    const nav = $('nav'); if (!nav) return;
    const falta = innerHeight - (vv.offsetTop + vv.height);
    const teclado = falta > 120 && vv.scale <= 1.01;
    document.body.classList.toggle('teclado', teclado);
    nav.style.setProperty('--nav-dy', !teclado && vv.scale <= 1.01 && Math.abs(falta) > 1 ? `${-falta}px` : '0px');
  };
  const pedir = () => { if (!pend) pend = requestAnimationFrame(ajustar); };
  vv.addEventListener('resize', pedir); vv.addEventListener('scroll', pedir); addEventListener('scroll', pedir, { passive: true });
  ajustar();
})();
setInterval(() => { if (document.visibilityState === 'visible') carregar(true); }, CFG.atualizarSegundos * 1000);
setInterval(() => { if (document.visibilityState === 'visible') carregarFontes(); }, 2 * 60 * 1000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (Date.now() - ultimaCarga > 5000) carregar(true);
  if (Date.now() - fontesEm > 2 * 60 * 1000) carregarFontes();
  conferirVersao();
});

// ---------- marcar (com desfazer) ----------
let tt, desfazer = null;
function toast(m, festa, undo) {
  const el = $('toast'); $('tmsg').textContent = m; el.classList.toggle('festa', !!festa);
  desfazer = undo || null; $('tdes').hidden = !undo;
  el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => { el.classList.remove('on'); desfazer = null; }, undo ? 5000 : 3200);
}
async function mudar(id, estado, mot, semAviso, volta, nota, modo, pend) {
  const [, p] = acharV(id); const t = p?.tarefas.find(x => x.id === id);
  if (!t) return;
  const antesFalta = faltam(p).length, antesAt = atrasadas(p).length;
  const antes = { estado: t.estado, marcado_em: t.marcado_em, marcado_por: t.marcado_por, motivo: t.motivo };
  Object.assign(t, { estado, marcado_em: estado === 'aberta' ? null : new Date().toISOString(), marcado_por: estado === 'aberta' ? null : D.eu.nome, motivo: estado === 'adiada' ? mot : null, volta: estado === 'adiada' ? (volta || null) : null });
  redesenhar();
  ocupado++;
  try {
    const r = await rpc('tarefas_marcar', { p_chave: chave, p_id: id, p_estado: estado, p_motivo: mot || null, ...(estado === 'adiada' && volta ? { p_volta: volta } : {}), ...(estado === 'adiada' && nota ? { p_nota: nota } : {}), ...(estado === 'adiada' && modo && modo !== 'adiar' ? { p_modo: modo, p_pendencia: !!pend } : {}) });
    Object.assign(t, r);
  } catch (e) {
    Object.assign(t, antes); redesenhar();
    toast(e.negado ? 'Este link não vale mais.' : 'Não salvou: confira a internet e toque de novo.');
    return;
  } finally { ocupado--; }
  if (semAviso) return;
  const undo = () => mudar(id, antes.estado, antes.motivo, true).then(() => toast('Desfeito.'));
  if (estado === 'adiada') return toast(`${modo === 'nota' ? 'Nota criada' : modo === 'reagendar' ? 'Reagendada' : 'Adiada'}: volta ${rotVolta(volta, D.data)}. ${modo !== 'adiar' && pend ? 'Foi para o Carlos avaliar.' : 'O Carlos vê o porquê.'}`, false, undo);
  if (estado !== 'feita') return;
  document.querySelector(`.task[data-id="${id}"]`)?.classList.add('pulse');
  try { navigator.vibrate?.(12); } catch (e) {}
  if (antesFalta && !faltam(p).length) { const sr = esperandoDe(p).length, kh = kommoHoje(p).length; return sr || kh ? toast(`Plano de hoje feito. ${sr ? `Ainda ${sr > 1 ? `${sr} pacientes esperam` : '1 paciente espera'} resposta: veja em Responder agora.` : (kh === 1 ? 'Falta 1 tarefa do Kommo que vence hoje.' : `Faltam ${kh} tarefas do Kommo que vencem hoje.`)}`, false, undo) : !kommoLido() ? toast('Plano de hoje feito. Falta conferir o Kommo.', false, undo) : toast(`Dia encerrado, ${p.nome}. Obrigado 🌷`, true, undo); }
  if (antesAt && !atrasadas(p).length) return toast('Nada mais atrasado. Respira 🌷', true, undo);
  toast(VIVAS[(id + p.tarefas.length) % VIVAS.length].replace('{n}', (t.dados?.n || '').split(' ')[0] || 'A pessoa'), false, undo);
}
const TELA_ACAO = { 'gch-copiar': ['gancho', 'ia'], 'ia-copiar': ['pergunta', 'ia'], 'cad-copiar': ['caminho', 'modelo'], 'copiar-hero': ['proxima', 'modelo'], 'copiar': ['tarefa', 'modelo'], 'copiar-se': ['lista', 'modelo'] };
// Rótulos fechados da situação: a descrição livre da tarefa pode trazer nome ou dado de saúde, então não sai
const SITUACOES_COPIA = ['espera_janela_aberta', 'espera_janela_fechada', 'espera', 'ficha', 'proxima', 'confirmar', 'tarefa', 'lista', 'pergunta', 'caminho'];
function situacaoCopia(tela, esp) {
  if (esp) { const j = esp.situacao?.janela; return j ? (j.aberta ? 'espera_janela_aberta' : 'espera_janela_fechada') : 'espera'; }
  return SITUACOES_COPIA.includes(tela) ? tela : 'ficha';
}
// Nome sem diferença de maiúsculas, acento nem espaço: "ana  LIMA" e "Ana Lima" saem como [nome]
const VARIANTES = { a: 'aáàâãä', e: 'eéèêë', i: 'iíìîï', o: 'oóòôõö', u: 'uúùûü', c: 'cç', n: 'nñ' };
function padraoNome(p) {
  return [...p].map(ch => {
    if (/\s/.test(ch)) return '\\s+';
    const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return VARIANTES[base] ? `[${VARIANTES[base]}]` : ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }).join('');
}
// Sem lookbehind (iPhones antigos não têm): o caractere antes do nome entra no grupo e volta no lugar
function limpaNomes(txt, nome) {
  let s = String(txt || '');
  const partes = String(nome || '').trim().split(/\s+/).filter(p => p.length >= 3);
  if (!partes.length) return s;
  const pedacos = [partes.join(' '), ...partes].sort((x, y) => y.length - x.length);
  for (const p of pedacos) s = s.replace(new RegExp(`(^|[^\\p{L}])${padraoNome(p)}(?![\\p{L}])`, 'giu'), '$1[nome]');
  return s;
}
// Aprender com o que foi enviado (28/12): cada cópia, de qualquer botão, vai à função com o texto (sem nomes),
// a situação, a origem, a abordagem escolhida e a versão do app. Sem lead conhecido não há o que cruzar, então não grava.
// Nunca atrapalha a cópia: qualquer erro aqui é engolido.
function registrarCopia(btn, alvo) {
  try {
    const b = btn.closest('a, button') || btn;
    let tela = b.dataset.cop, ideia = b.dataset.ideia;
    if (!tela) [tela, ideia] = TELA_ACAO[b.dataset.a] || ['copia', 'modelo'];
    const cont = b.closest('[data-id], [data-hero]');
    const tid = cont ? Number(cont.dataset.id ?? cont.dataset.hero) : NaN;
    const vista = Number.isFinite(tid) && tid > 0 ? acharV(tid)[0] : null;
    const esp = tela === 'gancho' ? gch?.esp : null;
    const abs = tela === 'gancho' ? (gch?.r?.abordagens || []) : tela === 'pergunta' ? (iaR?.abordagens || []).filter(x => x && x.mensagem) : [];
    const sel = tela === 'gancho' ? Number(gch?.sel) : Number(iaSel);
    const ab = abs[sel] || null;
    const lead = Number((b.getAttribute('href') || '').match(/\/leads\/detail\/(\d+)/)?.[1]) || Number(vista?.lead) || (tela === 'gancho' ? Number(gch?.lead) : 0) || Number(iaCtx?.lead) || 0;
    if (!(lead > 0)) return;
    const nome = vista?.n || gch?.n || iaCtx?.n || '';
    funcao({
      acao: 'registrar_copia', lead, tela, ideia: ideia || 'ia', situacao: situacaoCopia(tela, esp),
      origem: vista?.tp?.tipo || esp?.tp?.tipo || '', abordagem: ab ? String(ab.nome || '').slice(0, 60) : '', posicao: ab ? sel : -1,
      texto: limpaNomes(alvo?.textContent || '', nome).slice(0, 2000), regras: VERSAO,
    }).catch(() => {});
  } catch (e) { /* o registro nunca atrapalha a cópia */ }
}
function copiar(btn, alvo) {
  if (!alvo) return;
  registrarCopia(btn, alvo);
  const txt = alvo.textContent, rot = btn.textContent;
  Promise.resolve().then(() => navigator.clipboard.writeText(txt)).then(() => {
    btn.textContent = 'Copiado ✓'; btn.classList.add('ok');
    setTimeout(() => { btn.textContent = rot; btn.classList.remove('ok'); }, 2200);
  }).catch(() => { const r = document.createRange(); r.selectNodeContents(alvo); const s = getSelection(); s.removeAllRanges(); s.addRange(r); btn.textContent = 'Selecionado: copie'; });
}

// ---------- Ajustes (aparência e tamanho do texto) ----------
function abrirFolha() { aplicarPrefs(); janelaAbre($('folha')); $('folha').querySelector('[aria-checked=true]')?.focus({ preventScroll: true }); }
function fecharFolha() { janelaFecha($('folha')); document.querySelector('.ajb')?.focus({ preventScroll: true }); }

// ---------- Pergunte à IA ----------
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
  // o que é só sobre a consulta está no caminho; aqui ficam o tratamento e as dúvidas, sem duas respostas para a mesma fala
  const prontas = OBJ.filter(o => !soCaminho(o, donoIA())), temas = [...new Set(prontas.map(o => o.tema))];
  return `<button type="button" class="arv-ac" data-arv-no=""><span class="arv-ic">${ICONE_ARVORE}</span><span class="arv-ac-t"><b>Caminho até a consulta</b><small>Valor, medo, dúvidas, agenda e silêncio</small></span>${ARV_SETA}</button><details class="ia-pr"><summary>Respostas prontas para objeções <span>${prontas.length}</span></summary>${temas.map(t => `<h5>${esc(t)}</h5><div class="ia-pr-l">${prontas.filter(o => o.tema === t).map(o => `<button data-obj="${esc(o.id)}">${esc(o.titulo_lista || o.titulo)}</button>`).join('')}</div>`).join('')}</details>`;
}
function abrirIA(ctx) {
  iaCtx = ctx && ctx.n ? ctx : null; iaR = null;
  $('iactx').innerHTML = iaCtx ? `<div class="ia-ctx"><span>Sobre <b>${esc(iaCtx.n)}</b>${iaCtx.x ? ': ' + esc(iaCtx.x) : ''}</span><button class="link" data-a="ia-semctx">tirar</button></div>` : '';
  $('iaex').innerHTML = prontasHTML();
  $('iares').innerHTML = '';
  janelaAbre($('iaf'));
  requestAnimationFrame(() => { if ($('iaf').classList.contains('on')) $('iaq').focus({ preventScroll: true }); });
}
function fecharIA() {
  pararVoz(); iaCtl?.abort();
  janelaFecha($('iaf'));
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
    ${r.caminho ? `<button type="button" class="arv-ob" data-arv-no="${r.arvore}">${ICONE_ARVORE}<span>Ver a resposta no Caminho até a consulta</span></button>${r.achada ? '<p class="ia-av">Não era isso? <button class="link" data-a="ia-forcar">Pedir à IA uma versão para este caso</button></p>' : ''}` : r.pronta ? `<p class="ia-av">Texto padrão da KF${r.achada ? `, achado pelo que foi escrito (“${esc(r.titulo)}”)` : ''}${r.motivo ? `. A IA não respondeu agora (${esc(r.motivo)})` : ''}. Troque o que estiver entre colchetes antes de enviar.${r.achada ? ' <button class="link" data-a="ia-forcar">Pedir à IA uma versão para este caso</button>' : ''}</p>${r.arvore ? `<button type="button" class="arv-ob" data-arv-no="${r.arvore}">${ICONE_ARVORE}<span>Abrir no Caminho até a consulta</span></button>` : ''}` : r.personalizada ? `<p class="ia-av">Escrita agora pela IA, com a conduta da KF para “${esc(r.objecao)}”. Leia antes de enviar.</p>` : `<p class="ia-av">Sugestão da IA com as regras da KF. Leia antes de enviar.</p>`}</div>`;
}
function mostrarPronta(o, achada, motivo) {
  if (soCaminho(o, donoIA())) { mostrarIA({ ...o, abordagens: [], porque: '', caminho: true, achada }); return; }
  const nome = primeiroNome();
  iaSel = o.recomendada || 0;
  mostrarIA({ ...o, pronta: true, achada, motivo, abordagens: o.abordagens.map(a => ({ ...a, mensagem: a.mensagem.replace(/\[Nome\]/g, nome) })) });
}
async function perguntarIA(forcar) {
  const q = $('iaq').value.trim();
  if (q.length < 3) { $('iaq').focus(); return; }
  const o = forcar ? null : acharObjecao(q);
  if (o && (!iaCtx?.n || o.so_consulta)) { iaCtl?.abort(); mostrarPronta(o, true); return; }
  iaCtl?.abort(); iaCtl = new AbortController();
  $('iago').disabled = true; $('iago').textContent = 'Pensando…';
  $('iares').innerHTML = `<div class="ia-load"><i></i><i></i><i></i></div>`;
  try {
    // objeção conhecida + paciente no contexto: a IA escreve para a pessoa, com a conduta da base (23/12)
    const out = o ? await funcao({ acao: 'objecao', objecao: resumoObj(o), contexto: iaCtx, evitar: angulosUsados() }, iaCtl.signal)
      : await funcao({ acao: 'ia', pergunta: q, contexto: iaCtx }, iaCtl.signal);
    if (o && (out.erro || !out.r?.abordagens?.length)) { mostrarPronta(o, true, out.erro || 'A IA não trouxe saídas.'); return; }
    if (out.erro) $('iares').innerHTML = `<p class="ia-av">${esc(out.erro)}</p>`;
    else if (o) { iaSel = Math.max(0, Number(out.r.recomendada) || 0); mostrarIA({ ...out.r, conduta: out.r.conduta || o.conduta, personalizada: true, objecao: o.titulo }); }
    else if (out.r && out.r.conduta) { iaSel = Math.max(0, Number(out.r.recomendada) || 0); mostrarIA(out.r); }
    else $('iares').innerHTML = `<div class="ia-r"><p>${esc(out.texto || 'Sem resposta.')}</p></div>`;
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    if (o) { mostrarPronta(o, true, erroIA(e, 'Não consegui agora.')); return; }
    $('iares').innerHTML = `<p class="ia-av">${esc(erroIA(e, 'Não consegui responder agora.'))}</p>`;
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
  const ko = e.target.closest('a.kommo-abrir[data-cop]');
  if (ko) { const alvo = ko.closest('.task, .hero, .gch')?.querySelector('.msg, .hero-m, #gchmsg'); if (alvo) copiar(ko, alvo); return; }
  const a = e.target.closest('[data-a]')?.dataset.a;
  if (a === 'pac-abrir') { pacAberto = !pacAberto; renderHistT(); return; }
  if (a === 'mapa-abrir') { mapaAberto = true; pedirMapa(false); return; }
  if (a === 'mapa-atualizar') { pedirMapa(true); return; }
  if (a === 'copias-abrir') { copiasAberto = true; pedirCopias(false); return; }
  if (a === 'copias-atualizar') { pedirCopias(true); return; }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList?.contains('pz-tocar')) { e.preventDefault(); e.target.click(); return; }
  const hb = e.target.closest('[data-hist]'); if (hb) { e.preventDefault(); e.stopPropagation(); abrirHist(hb.dataset.hist, hb.dataset.hn, !!hb.dataset.esp, hb.dataset.esp ? acharEsp(hb.dataset.esp) : null); return; }
  if (a === 'hist-fechar') { fecharHist(); return; }
  if (a === 'ficha-transf') { // Transferir a partir da ficha: a troca abre na gaveta, por cima da lista (Carlos, 23/12)
    const id = Number(e.target.closest('[data-id]').dataset.id), [t, p] = acharV(id);
    if (!t) return;
    fecharHist(); mandando = id; mandPara = destinos(p)[0] || null; mandPorque = ''; adiando = mudando = desfazendo = vendoAj = null; abertos.add(id); render(); return;
  }
  if (a === 'pacb-ver') { // banner sem paciente com id: abre a lista de Esperando
    pacbFechar(); if (!$('hist').hidden) fecharHist();
    if (!['fazer', 'hoje'].includes(souDono() && aba === D.eu.id ? vistaC : vista)) { vista = 'fazer'; vistaC = 'hoje'; }
    abrirQuadro('esp');
    return;
  }
  if (a === 'pacb-agora') { localStorage.setItem('pacb-pausa', String(Date.now() + PACB_PAUSA)); pacbFechar(); return; }
  if (a === 'aviso-ver') { // abre a folha "Esperando", com a ficha de cada uma a um toque
    if (!$('hist').hidden) fecharHist();
    if (!['fazer', 'hoje'].includes(souDono() && aba === D.eu.id ? vistaC : vista)) { vista = 'fazer'; vistaC = 'hoje'; }
    abrirQuadro('esp');
    return;
  }
  if (a === 'qd-fechar') { fecharQuadro(); return; }
  if (a === 'gch-criar') { criarGanchos(true); return; }
  if (a === 'gch-ja') { marcarJaConversamos(); return; }
  if (a === 'gch-outras') { criarGanchos(true); return; }
  if (a === 'qual-criar') { criarQualificacao(); return; }
  if (a === 'qual-copiar') { copiarQualificacao(e.target.closest('button')); return; }
  if (a === 'gch-copiar') { copiar(e.target.closest('button'), $('gchmsg')); return; }
  if (a === 'cad-copiar') { copiar(e.target.closest('button'), e.target.closest('li').querySelector('[data-txt]')); return; }
  const gb = e.target.closest('[data-gab]'); if (gb && gch) { gch.sel = Number(gb.dataset.gab); desenharGanchos(); return; }
  if (a === 'copiar-nome') { const b = e.target.closest('button'); Promise.resolve().then(() => navigator.clipboard.writeText(b.dataset.nome)).then(() => { b.textContent = 'Copiado'; setTimeout(() => { b.textContent = 'Copiar nome'; }, 1600); }).catch(() => {}); return; }
  if (a === 'hist-ia') { const h = histAtual; fecharHist(); if (h) abrirIA({ n: h.n, x: '' }); return; }
  if (e.target.closest('a.nk')) return;
  const mb = e.target.closest('[data-mic]'); if (mb) { e.preventDefault(); ditar(mb); return; }
  if (e.target.closest('#tdes')) { const f = desfazer; desfazer = null; $('toast').classList.remove('on'); f?.(); return; }
  if (a === 'ajustes') { abrirFolha(); return; }
  if (a === 'fechar') { fecharFolha(); return; }
  const tu = e.target.closest('[data-tema-ui]'); if (tu) { P.tema = tu.dataset.temaUi; salvarPrefs(); return; }
  const tx = e.target.closest('[data-texto]'); if (tx) { P.texto = Number(tx.dataset.texto); salvarPrefs(); return; }
  const eu = e.target.closest('[data-estilo-ui]'); if (eu) { P.estilo = eu.dataset.estiloUi === 'relevo' ? 'relevo' : 'classico'; salvarPrefs(); return; }
  if (e.target.id === 'veu') { if (!$('arv').hidden) fecharArvore(); else if (!$('gav').hidden) fecharGaveta(); else if (!$('hist').hidden) fecharHist(); else if (!$('iaf').hidden) fecharIA(); else if (!$('folha').hidden) fecharFolha(); else fecharQuadro(); return; }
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
  const vt = e.target.closest('[data-vista]'); if (vt) { vista = vt.dataset.vista; quadro = null; if (vt.classList.contains('al')) { redesenhar(); document.getElementById('panorama')?.scrollIntoView({ behavior: 'smooth' }); } else trocaTela(redesenhar); return; }
  const vc = e.target.closest('[data-vista-c]'); if (vc) { const v = vc.dataset.vistaC; if (QUADRO_DE[v] && !vc.matches('[role=tab]')) { vistaC = 'hoje'; abrirQuadro(QUADRO_DE[v]); } else { vistaC = v; quadro = null; if (vc.classList.contains('al')) redesenhar(); else trocaTela(redesenhar); } return; }
  const qa = e.target.closest('[data-qa]') || (!e.target.closest('a,button,details') && e.target.closest('[data-q]'));
  if (qa) { const id = Number(qa.dataset.qid) || null; abrirQuadro(qa.dataset.qa || qa.dataset.q, id); return; }
  const hm = e.target.closest('.hero-m'); if (hm && !e.target.closest('button')) { hm.classList.toggle('toda'); return; }
  const pvi = e.target.closest('[data-pv-ir]'); if (pvi) { quadro = null; if (souDono() && aba === D.eu.id) vistaC = 'panorama'; vista = 'panorama'; pv = pvi.dataset.pvIr; redesenhar(); document.getElementById('panorama')?.scrollIntoView({ behavior: 'smooth' }); return; }
  const pb = e.target.closest('[data-pv]'); if (pb) { pv = pb.dataset.pv; redesenhar(); return; }
  const vai = e.target.closest('[data-vai]');
  if (vai) { const g = vai.dataset.vai; if (g === 'semana') abertos.add('semana'); const dono = souDono() && aba === D.eu.id; const k = dono ? 'meu' : QUADRO_DE[g] || 'hoje'; if (dono) vistaC = 'hoje'; else vista = 'fazer'; if (quadro === k) { document.getElementById('g-' + g)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; } abrirQuadro(k); requestAnimationFrame(() => document.getElementById('g-' + g)?.scrollIntoView({ block: 'start' })); return; }
  const cp = e.target.closest('[data-copia]'); if (cp) { copiar(cp, cp.closest('.body').querySelector('.msg')); return; }
  if (a === 'foco-entrar') { const p = pessoa(aba); const h = e.target.closest('[data-hero]'); if (p) entrarFoco(p, Number(h?.dataset.hero) || 0); return; }
  if (a === 'foco-prox') { andarFoco(1); return; }
  if (a === 'foco-ant') { andarFoco(-1); return; }
  if (a === 'foco-sair') { sairFoco(); return; }
  const hr = e.target.closest('[data-hero]');
  if (hr && a) {
    const id = Number(hr.dataset.hero);
    if (a === 'copiar-hero') { copiar(e.target.closest('button'), hr.querySelector('.hero-m')); return; }
    if (a === 'feito-hero') { mudar(id, 'feita'); return; }
  }
  const avb = e.target.closest('[data-aval]');
  if (avb) { const id = Number(avb.closest('[data-aj]').dataset.aj); if (avb.dataset.aval === 'nao') { reprovando = id; reprPorque = ''; redesenhar(); setTimeout(() => $('naop')?.focus({ preventScroll: true }), 30); } else avaliar(id, 'ok'); return; }
  if (a === 'nao-cancelar') { reprovando = null; reprPorque = ''; redesenhar(); return; }
  const nm = e.target.closest('[data-nmot]'); if (nm) { reprPorque = nm.dataset.nmot; redesenhar(); return; }
  const tk = e.target.closest('.task');
  if (!tk || !D) return;
  const id = Number(tk.dataset.id), [t, p] = acharV(id);
  if (!t) return;
  if (a === 'copiar') { copiar(e.target.closest('button'), tk.querySelector('.msg')); return; }
  if (a === 'copiar-se') { copiar(e.target.closest('button'), e.target.closest('li').querySelector('[data-txt]')); return; }
  if (a === 'ia-t') { abrirIA({ n: t.n, x: t.x, s: t.s, i: t.i }); return; }
  if (a === 'obj-ia') { gerarObjecao(t); return; }
  if (a === 'marcar' || a === 'desfazer') {
    if (t.estado === 'feita' && (podeMarcar(p) || souDono())) { desfazendo = id; desPorque = ''; adiando = null; mudando = null; vendoAj = null; mandando = null; abertos.add(id); render(); setTimeout(() => $('desp')?.focus(), 50); return; }
    if (a === 'marcar' && podeMarcar(p)) { mudar(id, 'feita'); seguirFoco(id); }
    return;
  }
  if (a === 'desfazer-cancelar') { desfazendo = null; desPorque = ''; render(); return; }
  if (a === 'ver-aj') { vendoAj = id; adiando = mudando = desfazendo = mandando = null; render(); return; }
  if (a === 'aj-fechar') { vendoAj = null; render(); return; }
  const dm = e.target.closest('[data-dmot]'); if (dm) { desPorque = dm.dataset.dmot; render(); return; }
  const vb = e.target.closest('[data-volta]'); if (vb) { voltaEm = Number(vb.dataset.volta); dataVolta = null; render(); return; }
  const mo = e.target.closest('[data-modo]'); if (mo) { modoAdiar = mo.dataset.modo; render(); return; }
  const pd = e.target.closest('[data-pend]'); if (pd) { pendAdiar = pd.dataset.pend === '1'; render(); return; }
  const mtv = e.target.closest('[data-mot]'); if (mtv) { motivo = mtv.dataset.mot; render(); return; }
  if (a === 'adiar') { adiando = id; mudando = desfazendo = vendoAj = mandando = null; voltaEm = 1; dataVolta = null; modoAdiar = 'adiar'; notaAdiar = ''; pendAdiar = true; sugAdiar = ''; motivo = PEDIU_TEMPO.test(`${t.s || ''} ${t.x || ''} ${t.i || ''}`) ? 'Pediu um tempo' : ''; abertos.add(id); render(); return; }
  if (a === 'cancelar') { adiando = null; motivo = ''; render(); return; }
  if (a === 'hoje') { mudar(id, 'aberta'); return; }
  if (a === 'mudar') { mudando = id; adiando = desfazendo = vendoAj = mandando = null; mudCampo = t.atraso ? 'm' : 'nivel'; mudValor = mudCampo === 'm' ? (t.m || '') : ''; mudPorque = ''; mudPedir = false; abertos.add(id); render(); return; }
  if (a === 'mudar-cancelar') { mudando = null; mudValor = ''; mudPorque = ''; render(); return; }
  if (a === 'mandar') { mandando = id; mandPara = destinos(p)[0] || null; mandPorque = ''; adiando = mudando = desfazendo = vendoAj = null; abertos.add(id); render(); return; }
  if (a === 'mandar-cancelar') { mandando = null; mandPorque = ''; render(); return; }
  const mp = e.target.closest('[data-mpara]'); if (mp) { mandPara = mp.dataset.mpara; render(); return; }
  const mm = e.target.closest('[data-mandmot]'); if (mm) { mandPorque = mm.dataset.mandmot; render(); return; }
  const mc = e.target.closest('[data-mcampo]'); if (mc) { mudCampo = mc.dataset.mcampo; mudValor = mudCampo === 'm' ? (t.m || '') : ''; render(); return; }
  const mn = e.target.closest('[data-mnivel]'); if (mn) { mudValor = mn.dataset.mnivel; render(); return; }
  if (e.target.closest('.adiar') || e.target.closest('.mudarf') || e.target.closest('.qa') || tk.classList.contains('gv')) return;
  if (e.target.closest('.row')) { tk.classList.toggle('open'); if (tk.classList.contains('open')) abertos.add(id); else abertos.delete(id); }
});
document.addEventListener('toggle', e => {
  const d = e.target; if (!d.matches || !d.matches('details[data-det]')) return;
  if (d.open) abertos.add(d.dataset.det); else abertos.delete(d.dataset.det);
}, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('arv').hidden) fecharArvore(); else if (!$('gav').hidden) fecharGaveta(); else if (!$('hist').hidden) fecharHist(); else if (!$('iaf').hidden) fecharIA(); else if (!$('folha').hidden) fecharFolha(); else if (!$('qd').hidden) fecharQuadro(); }
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && e.target.id === 'iaq') perguntarIA(false);
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.al[data-vista]')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'dtv') { const v = e.target.value || null; if (v && (v < diaVolta(D.data, 1) || v > diaVolta(D.data, 60))) { toast('Escolha uma data entre amanhã e daqui a 60 dias.'); return; } dataVolta = v; if (dataVolta) { voltaEm = 0; render(); } return; }
  if (e.target.id === 'nota') { notaAdiar = e.target.value; const f = e.target.closest('form'); if (f) f.querySelector('[type=submit]').disabled = motivo.trim().length < 3 || notaAdiar.trim().length < 3; return; }
  if (e.target.id === 'sug') { sugAdiar = e.target.value; return; }
  if (e.target.id === 'naop') { reprPorque = e.target.value; e.target.closest('form').querySelector('[type=submit]').disabled = reprPorque.trim().length < 5; return; }
  if (e.target.id === 'mandp') { mandPorque = e.target.value; e.target.closest('form').querySelector('[type=submit]').disabled = mandPorque.trim().length < 5; return; }
  if (e.target.id === 'desp') { desPorque = e.target.value; e.target.closest('form').querySelector('[type=submit]').disabled = desPorque.trim().length < 5; return; }
  const mf = e.target.closest?.('.mudarf');
  if (mf) {
    if (e.target.id === 'mudm') mudValor = e.target.value;
    if (e.target.id === 'mudp') mudPorque = e.target.value;
    if (e.target.id === 'mudpedir') mudPedir = e.target.checked;
    const [t] = acharV(mudando); if (!t) return;
    const ok = mudPorque.trim().length >= 5 && (mudCampo === 'nivel' ? mudValor && mudValor !== t.nivel : mudValor.trim() && mudValor.trim() !== (t.m || '').trim());
    mf.querySelector('[type=submit]').disabled = !ok;
    if (e.target.id === 'mudm') { const tem = !!regraAjuste(t), aviso = mf.querySelector('.pd-aviso'); if (tem !== !!aviso) { const pos = e.target.selectionStart; render(); const n = $('mudm'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } } }
    return;
  }
  if (e.target.id !== 'mot') return;
  motivo = e.target.value;
  e.target.closest('form').querySelector('[type=submit]').disabled = motivo.trim().length < 3 || (modoAdiar === 'nota' && notaAdiar.trim().length < 3);
});
document.addEventListener('change', e => { if (e.target.id === 'dtv') e.target.dispatchEvent(new Event('input', { bubbles: true })); });
document.addEventListener('submit', e => {
  const nf = e.target.closest('.naof');
  if (nf) { e.preventDefault(); if (!nf.querySelector('[type=submit]').disabled) avaliar(Number(nf.closest('[data-aj]').dataset.aj), 'nao', reprPorque.trim()); return; }
  const mdf = e.target.closest('.mandarf');
  if (mdf) { e.preventDefault(); if (!mdf.querySelector('[type=submit]').disabled) mandarItem(Number(mdf.closest('.task').dataset.id)); return; }
  const df = e.target.closest('.desfazerf');
  if (df) { e.preventDefault(); if (!df.querySelector('[type=submit]').disabled) desfazerItem(Number(df.closest('.task').dataset.id)); return; }
  const mf = e.target.closest('.mudarf');
  if (mf) { e.preventDefault(); if (!mf.querySelector('[type=submit]').disabled) ajustar(Number(mf.closest('.task').dataset.id)); return; }
  const f = e.target.closest('.adiar');
  if (!f) return;
  e.preventDefault();
  const id = Number(f.closest('.task').dataset.id), m = motivo.trim();
  if (m.length < 3) return;
  const v = dataVolta || diaVolta(D.data, voltaEm);
  const nt0 = modoAdiar === 'nota' ? notaAdiar.trim() : '';
  if (modoAdiar === 'nota' && nt0.length < 3) return;
  // horário sugerido pela Deise vai junto na nota (a agenda do Faccia não é mexida por aqui)
  const sg = modoAdiar !== 'adiar' && $('sug') ? sugAdiar.trim() : '';
  const nt = sg ? `Sugerir ${sg}${nt0 ? ' · ' + nt0 : ''}` : nt0;
  const modo = modoAdiar, pend = modo !== 'adiar' ? pendAdiar : null;
  adiando = null; motivo = ''; dataVolta = null; modoAdiar = 'adiar'; notaAdiar = ''; pendAdiar = true; sugAdiar = '';
  mudar(id, 'adiada', m, false, v, nt, modo, pend);
  seguirFoco(id);
});

// ---------- lembretes no celular (9h e 15h) ----------
const ehIOS = /iP(hone|ad|od)/.test(navigator.userAgent);
const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const b64u = s => { const p = '='.repeat((4 - s.length % 4) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
let swReg = null;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(r => { swReg = r; estadoLembrete(); }).catch(() => {});
async function estadoLembrete(txt) {
  const bt = $('lembrete'), d = $('lembrete-d'); if (!bt) return;
  const pode = 'PushManager' in window && 'Notification' in window && swReg;
  if (!pode) { bt.hidden = true; d.textContent = ehIOS && !instalado ? 'No iPhone: toque em Compartilhar e "Adicionar à Tela de Início", abra o Plano KF por lá e volte aqui.' : 'Este navegador não recebe lembretes.'; return; }
  const sub = await swReg.pushManager.getSubscription();
  bt.hidden = false; bt.textContent = sub ? 'Desligar lembretes' : 'Ativar lembretes'; bt.dataset.on = sub ? '1' : '';
  d.textContent = txt || (sub ? 'Ligado neste aparelho: às 9h e às 15h, um aviso com o que falta de hoje. Às 9h, também as combinadas que voltam no dia.' : Notification.permission === 'denied' ? 'Os avisos estão bloqueados nas configurações do navegador para este site.' : 'Às 9h e às 15h, um aviso com o que falta de hoje. Às 9h, também as combinadas que voltam no dia.');
}
document.addEventListener('click', async e => {
  if (e.target.id !== 'lembrete' || !swReg) return;
  const bt = e.target; bt.disabled = true;
  try {
    let sub = await swReg.pushManager.getSubscription();
    if (bt.dataset.on) { if (sub) { await rpc('tarefas_push', { p_chave: chave, p_sub: sub.toJSON(), p_ativo: false }).catch(() => {}); await sub.unsubscribe(); } await estadoLembrete('Lembretes desligados neste aparelho.'); }
    else {
      if (await Notification.requestPermission() !== 'granted') { await estadoLembrete('Sem permissão para avisos. Libere nas configurações do navegador.'); return; }
      sub = sub || await swReg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u((await funcao({ acao: 'vapid' })).pub) });
      await rpc('tarefas_push', { p_chave: chave, p_sub: sub.toJSON(), p_ativo: true });
      await estadoLembrete('Pronto. Às 9h e às 15h chega o aviso neste aparelho.');
    }
  } catch (x) { await estadoLembrete('Não consegui ligar agora. Tente de novo mais tarde.'); }
  finally { bt.disabled = false; }
});

// Caminho até a consulta (arvore.js): recebe daqui o que usa da página; o que muda com o tempo é lido na hora
const { ICONE_ARVORE, ARV_SETA, renderAcesso, fecharArvore } = window.criarArvore({
  $, esc, toast, copiar, nomeBonito, chaveG, ehPaciente, tarefaDe, itemDaFicha, janelaAbre, janelaFecha, fecharIA,
  get D() { return D; }, get histAtual() { return histAtual; }, get gch() { return gch; }, get iaCtx() { return iaCtx; },
});

aplicarPrefs();
liqSync();
carregar();
}


// ---------- gota do Relevo ----------
// Movimento do estudo "tela de foco líquida" (Carlos, 25/12): as peças sobem e se fundem numa gota no centro; a peça maior
// encolhe por último e vira a gota grande, que balança; dois pingos sobem para a massa e um pingo pende embaixo; a gota
// reabre na peça maior e as outras saem dela; o conteúdo volta do borrão. Campo de distância com fusão suave, pintado na
// placa de vídeo (WebGL) com luz pela inclinação da borda; sem WebGL, o mesmo campo em grade grossa no processador.
// A gota não recebe toque (pointer-events:none). Só na entrada do aplicativo: abas e janelas trocam com fade (Carlos, 28/12).
const gotaOn = () => document.documentElement.dataset.estilo === 'relevo' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
const gotaEscuro = () => { const ap = document.documentElement.dataset.aparencia; return ap === 'dark' || (!ap && matchMedia('(prefers-color-scheme: dark)').matches); };
const gotaApp = () => document.getElementById('app');
// relógio da gota: o tempo real, ou o do teste (KF_TESTE.relogio) para fotografar cada passo
const gotaAgora = () => (window.KF_TESTE && window.KF_TESTE.relogio ? window.KF_TESTE.relogio() : performance.now());
const gotaLimite = v => Math.max(0, Math.min(1, v));
const gotaE = (t, a, b) => { const x = gotaLimite((t - a) / (b - a)); return x * x * (3 - 2 * x); };
function gotaRets(els) {
  return [...els].map(e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width / 2, h: r.height / 2, r: Math.min(parseFloat(getComputedStyle(e).borderTopLeftRadius) || 24, r.height / 2, r.width / 2) }; })
    .filter(q => q.w > 8 && q.h > 8 && q.y - q.h < innerHeight && q.y + q.h > 0).slice(0, 12);
}
const GOTA_N = 16;
// a cor da massa é a do fundo do Relevo (--bg), lida da página, para a gota não mudar de tom ao entregar a tela
function gotaCores(esc) {
  // mercúrio: MD = chão escuro refletido, MH = céu claro refletido, CO = coral do Relevo refletido no horizonte
  const c = esc ? { F: [40, 46, 48], SB: [4, 6, 5], SA: .8, LA: .2, luz: 2.6, MD: [12, 14, 16], MH: [206, 212, 216], CO: [237, 160, 132] }
    : { F: [211, 219, 214], SB: [112, 132, 122], SA: .62, LA: 1, luz: .55, MD: [70, 76, 80], MH: [246, 248, 249], CO: [237, 160, 132] };
  try {
    const e = document.createElement('i'); e.style.cssText = 'position:fixed;visibility:hidden;background:var(--bg)'; document.body.append(e);
    const m = getComputedStyle(e).backgroundColor.match(/[\d.]+/g); e.remove();
    if (m && m.length >= 3 && (m.length < 4 || +m[3] === 1)) c.F = m.slice(0, 3).map(Number);
  } catch (e) {}
  return c;
}
// pintor na placa de vídeo: devolve pinta(formas, k) ou null. formas: [x, y, meia largura, meia altura, raio] em px de tela
// mercúrio (28/12, mercurio.js, do coordenador): uma só placa WebGL, reaproveitada em todas as gotas; sem WebGL ou com o
// contexto perdido, fica a reserva no processador (gotaCPU)
let gotaM = null;
function gotaGL() {
  if (gotaM === false || !window.Mercurio) return null;
  if (!gotaM) {
    const cv = document.createElement('canvas'), m = window.Mercurio(cv);
    if (!m) { gotaM = false; return null; }
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); gotaM = false; });
    gotaM = { cv, m };
  }
  const { cv, m } = gotaM;
  return { cv, pinta(L, k, t, escuro) {
    // f[5] é o tipo da peça: 2 gota, 5 cartão; a peça vai virando cartão ao assentar
    m.quadro({ pecas: L.map(f => ({ x: f[0], y: f[1], w: f[2], h: f[3], q: f[5] || 2 })), escuro, t, alfa: 1, dpr: Math.min(devicePixelRatio || 1, 1.5) });
  } };
}
// reserva sem WebGL: o mesmo campo em grade grossa (1/3 ou 1/4 da tela), no processador
function gotaCPU(W, H, cor) {
  const P = W > 900 ? 4 : 3, w = Math.ceil(W / P), hh = Math.ceil(H / P), cv = document.createElement('canvas');
  cv.width = w; cv.height = hh;
  const g = cv.getContext('2d'), im = g.createImageData(w, hh), px = im.data, D = new Float32Array(w * hh), { F, SB, SA, LA, MD, MH } = cor;
  for (let i = 3; i < px.length; i += 4) px[i] = 255;
  return { cv, pinta(L0, k) {
    const L = L0.map(f => f.map(v => v / P)), km = Math.max(.01, k / P);
    for (let y = 0, i = 0; y < hh; y++) for (let x = 0; x < w; x++, i++) {
      let d = 1e3;
      for (let j = 0; j < L.length; j++) {
        const f = L[j], ax = Math.abs(x - f[0]) - f[2] + f[4], ay = Math.abs(y - f[1]) - f[3] + f[4];
        const e = (ax > 0 && ay > 0 ? Math.sqrt(ax * ax + ay * ay) : ax > ay ? ax : ay) - f[4];
        const dif = Math.abs(d - e);
        if (dif < km) { const m = (km - dif) / km; d = (d < e ? d : e) - m * m * km * .25; } else if (e < d) d = e;
      }
      D[i] = d;
    }
    for (let y = 0, i = 0, c4 = 0; y < hh; y++) for (let x = 0; x < w; x++, i++, c4 += 4) {
      const c = D[i]; let r = F[0], gg = F[1], b = F[2];
      if (c < .5) {
        // mercúrio na reserva: o tom segue a inclinação da borda, como na placa (mais claro embaixo)
        const dn = D[(y < hh - 1 ? y + 1 : y) * w + x] - D[(y > 0 ? y - 1 : y) * w + x], t = Math.min(1, Math.max(0, .5 + dn * .35));
        r = MD[0] + (MH[0] - MD[0]) * t; gg = MD[1] + (MH[1] - MD[1]) * t; b = MD[2] + (MH[2] - MD[2]) * t;
      }
      if (c > -.5) {
        const m = c < .5 ? c + .5 : 1, s = D[(y > 2 ? y - 3 : 0) * w + (x > 1 ? x - 2 : 0)], l = D[(y < hh - 2 ? y + 2 : hh - 1) * w + (x < w - 2 ? x + 2 : w - 1)];
        let a = 1 - (s + 2) / 7; a = a <= 0 ? 0 : (a > 1 ? 1 : a) * (a > 1 ? 1 : a) * SA * m; r += (SB[0] - r) * a; gg += (SB[1] - gg) * a; b += (SB[2] - b) * a;
        a = 1 - (l + 2) / 5; a = a <= 0 ? 0 : (a > 1 ? 1 : a) * LA * m; r += (255 - r) * a; gg += (255 - gg) * a; b += (255 - b) * a;
      }
      px[c4] = r; px[c4 + 1] = gg; px[c4 + 2] = b;
    }
    g.putImageData(im, 0, 0);
  } };
}
// A: formas de partida; B(): formas de chegada (medidas quando a gota começa a reabrir)
// o: { IN, pausa, OUT, pingos, direto }. Resolve com a tela pronta ainda coberta; só então o canvas some.
let gotaLarga = null;  // a placa é uma só: gota nova encerra na hora a anterior, inclusive a que ainda está sumindo
function gotaCampo(A, B, o) {
  return new Promise(resolve => {
    gotaLarga?.();
    const W = innerWidth, H = innerHeight, esc = gotaEscuro(), cor = gotaCores(esc);
    const pintor = (window.KF_TESTE && window.KF_TESTE.semGL ? null : gotaGL()) || gotaCPU(W, H, cor), cv = pintor.cv;
    cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${H}px;z-index:30;pointer-events:none;opacity:${o.direto ? 1 : 0};transition:opacity .09s linear`;
    document.body.append(cv);
    const sc = Math.max(.55, Math.min(1, W / 720)), RG = 100 * sc, RP = 45 * sc, KM = 30 * sc;
    const CX = W / 2, CY = H * .4;
    const IN = o.IN, OUT = o.OUT, solta = IN + o.pausa, ep = o.pausa / 900;
    // de cima para baixo, com a peça maior na frente: é ela que vira a gota grande e reabre primeiro
    const ordem = fs => { const l = [...fs].sort((a, b) => a.y - b.y); let m = 0; l.forEach((f, i) => { if (f.w * f.h > l[m].w * l[m].h) m = i; }); l.unshift(l.splice(m, 1)[0]); return l; };
    const AO = ordem(A), t0 = gotaAgora();
    let raf = 0, tira = 0, Bx = null, feito = false;
    const fim = () => { if (feito) return; feito = true; cancelAnimationFrame(raf); resolve(); raf = requestAnimationFrame(() => { cv.style.transition = 'opacity .18s linear'; cv.style.opacity = '0'; }); tira = setTimeout(() => cv.remove(), 240); };
    gotaLarga = () => { feito = true; cancelAnimationFrame(raf); clearTimeout(tira); cv.remove(); resolve(); };
    setTimeout(fim, 6000);
    const quadro = () => {
      if (feito) return;
      const now = gotaAgora(), t = now - t0, h = t - IN;
      let forms, k;
      if (t < solta) {
        forms = AO;
        k = i => { if (i === 0) return gotaE(t, IN * .57, IN); const d = Math.min(i, 6) * IN * .045; return gotaE(t, d, d + IN * .7); };
      } else {
        if (!Bx) { Bx = ordem(B()); if (!Bx.length) return fim(); }
        forms = Bx;
        const u = t - solta;
        if (u > OUT) return fim();
        k = i => { if (i === 0) return 1 - gotaE(u, 0, OUT * .4); const d = Math.min(i, 6) * OUT * .012; return 1 - gotaE(u, OUT * .22 + d, OUT * .92 + d); };
      }
      const bal = h > 0 ? Math.sin(h / 500 * Math.PI * 2) * .1 * Math.exp(-h / 1100) * (1 - gotaE(t, solta, solta + OUT * .4)) : 0;
      const L = forms.map((f, i) => {
        const p = k(i), q = 1 - p, gw = i ? RP : RG * (1 + bal), gh = i ? RP : RG * (1 - bal * .8), gy = i ? CY - 25 * sc : CY;
        const w = f.w * q + gw * p; let hh = f.h * q + gh * p;
        if (p > .15 && p < .95) hh = Math.min(hh, 100 * sc);  // no movimento, nada de placa: a altura fica até ~100 px
        return [f.x * q + CX * p, f.y * q + gy * p, w, hh, Math.min(f.r * q + Math.min(gw, gh) * p, w, hh), 2 + 1.2 * (1 - p)];
      });
      if (o.pingos && h > 0) {
        // dois pingos que nascem embaixo e sobem para a massa; um pingo que pende sob a gota
        [[-60, 170, 70, 400, 1100], [60, 182, 58, 500, 1200]].forEach(([dx, dy, s, a, b]) => {
          a *= ep; b *= ep;
          const g = gotaE(h, a, a + 300 * ep) - gotaE(h, b - 200 * ep, b), p = gotaE(h, a + 100 * ep, b), r = s * sc / 2 * gotaLimite(g);
          if (r > .5) L.push([CX + dx * sc * (1 - p), CY + (dy * (1 - p) - 70 * p) * sc, r, r, r, 2]);
        });
        const tl = Math.sin(gotaLimite((h - 300 * ep) / (700 * ep)) * Math.PI) * (1 - gotaE(h, 900 * ep, 1300 * ep));
        if (tl > .02) L.push([CX, CY + 62 * sc, 26 * sc * tl, 40 * sc * tl, 26 * sc * tl, 2]);
      }
      pintor.pinta(L, .5 + (KM - .5) * gotaLimite(gotaE(t, 0, IN * .3) - gotaE(t, solta + OUT * .62, solta + OUT)), t0 ? (now - t0) / 1000 : 0, esc);
      raf = requestAnimationFrame(quadro);
    };
    quadro();
    if (!o.direto) requestAnimationFrame(() => { cv.style.opacity = '1'; });
  });
}
// o conteúdo volta do borrão, dentro das peças já no lugar
function gotaConteudo(app, espera) {
  app.classList.add('gota-vazio');
  app.classList.remove('gota-entra');
  setTimeout(() => { app.classList.add('gota-fim'); app.classList.remove('gota-vazio'); setTimeout(() => app.classList.remove('gota-fim'), 560); }, espera);
}
// entrada: as caixas do carregamento se fundem na gota; fn() monta a tela escondida; a gota reabre nos cartões
function gotaIntro(fn) {
  const app = gotaApp();
  if (!gotaOn() || !app) { fn(); return; }
  const sk = gotaRets(app.querySelectorAll('.sk .q'));
  app.classList.add('gota-entra');
  fn();
  const A = gotaRets(app.children);
  if (!A.length) { app.classList.remove('gota-entra'); return; }
  const P0 = sk.length ? sk : [{ x: innerWidth / 2, y: innerHeight * .4, w: 0, h: 0, r: 0 }];   // sem as caixas, a bola nasce do nada, no centro
  gotaCampo(P0, () => { const r = gotaRets(app.children); return r.length ? r : A; }, { IN: 700, pausa: 900, OUT: 800, pingos: true, direto: true }).then(() => { gotaConteudo(app, 240); });
}
// ---------- elástico nas bordas (Rubber Band, Carlos 26/12) ----------
// Arrastar ou rolar além do fim do conteúdo: a tela cede com resistência crescente e, ao soltar, volta com mola para o limite.
// Só age quando o dedo está na borda e puxa para fora; o resto da rolagem é do navegador. Os botões de segurar, o pop-up
// de nomes e a barra de baixo ficam de fora, para o gesto de segurar não mexer na tela. O movimento é só a propriedade
// translate do conteúdo (não muda a diagramação) e não conflita com o transform de abrir e fechar as folhas.
const ELASTICO_FORA = '.segurar,.hold,.pacb,.veu,nav,input,textarea,select,[contenteditable]';
const ELASTICO_TETO = 160, ELASTICO_RESISTE = 0.55;
const elasticoRola = e => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1;
// a rolagem é do body (o app rola dentro dele) ou de uma folha/gaveta/caixa que rola por si. Sem conteúdo além da tela,
// o body e as folhas também cedem: o iPhone faz o mesmo ao puxar uma página curta.
function elasticoAlvo(el) {
  for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
    if (e === document.body || e.matches('.folha,.gaveta') || elasticoRola(e)) return e;
  }
  return null;
}
const elasticoResiste = d => ELASTICO_TETO * (1 - 1 / (d * ELASTICO_RESISTE / ELASTICO_TETO + 1));
let eS = null, eY = 0, eX = 0, eOn = false, eSinal = 0, eVolta = null;
addEventListener('touchstart', e => {
  eS = null; eOn = false;
  if (e.touches.length !== 1 || !(e.target instanceof Element) || e.target.closest(ELASTICO_FORA)) return;
  eS = elasticoAlvo(e.target);
  if (eVolta) { clearTimeout(eVolta); eVolta = null; }
  eY = e.touches[0].clientY; eX = e.touches[0].clientX;
}, { passive: true });
addEventListener('touchmove', e => {
  if (!eS || e.touches.length !== 1) return;
  const t = e.touches[0], dy = t.clientY - eY, dx = t.clientX - eX;
  if (!eOn) {
    if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) { eS = null; return; } // gesto de lado: não é do elástico
    const topo = eS.scrollTop <= 0, fim = eS.scrollTop + eS.clientHeight >= eS.scrollHeight - 1; // sem overflow, os dois valem
    const fora = (dy > 0 && topo) || (dy < 0 && fim);
    if (!fora) { eY = t.clientY; eX = t.clientX; return; } // rolagem normal: o navegador segue
    eOn = true; eSinal = dy > 0 ? 1 : -1; eY = t.clientY;
    if (eVolta) { clearTimeout(eVolta); eVolta = null; }
    eS.classList.remove('elastico-volta');
    eS.classList.add('elastico');
  }
  if (e.cancelable) e.preventDefault();
  const puxa = Math.max(0, (t.clientY - eY) * eSinal);
  eS.style.setProperty('--el', `${(eSinal * elasticoResiste(puxa)).toFixed(1)}px`);
}, { passive: false });
function elasticoSolta() {
  if (!eS) return;
  const s = eS, era = eOn;
  eS = null; eOn = false;
  if (!era) return;
  s.classList.add('elastico-volta');
  s.style.setProperty('--el', '0px');
  eVolta = setTimeout(() => {
    eVolta = null; s.classList.remove('elastico', 'elastico-volta'); s.style.removeProperty('--el');
  }, 650);
}
addEventListener('touchend', elasticoSolta, { passive: true });
addEventListener('touchcancel', elasticoSolta, { passive: true });
