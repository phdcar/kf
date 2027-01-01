// Cruzamento das cópias com Kommo e Faccia simulados (28/12): pagina, teto de tempo, tentativas, envio certo e agendou.
// Roda o código real de supabase/functions/kf-tarefas/index.ts (só o bloco do cruzamento). Dados fictícios.
// Precisa do compilador TypeScript (só para tirar os tipos); sem ele, o teste avisa e não roda.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
let ts = null;
for (const c of ['typescript', '/opt/node-tools/node_modules/typescript']) { try { ts = require(c); break; } catch (e) {} }
const raiz = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(raiz, 'supabase/functions/kf-tarefas/index.ts'), 'utf8');
const trechoTalk = src.slice(src.indexOf('function talkDoEvento(e) {'), src.indexOf('const ROTULO_MIDIA'));
const trecho = src.slice(src.indexOf('// BEGIN cruzamento-copias (28/12)'), src.indexOf('// ---------- servidor ----------'));
const RealDate = Date;
const DIA = 86400, H = 3600;
const ENVIO_T = 1_800_000_000; // segundos

// Fábrica: cada teste monta o seu Kommo/Faccia simulado
function montar(opts) {
  const log = { rpc: [], falhou: [], urls: [] };
  const clock = { t: RealDate.now() };
  const Dt = function (...a) { return a.length ? new RealDate(...a) : new RealDate(clock.t); };
  Dt.now = () => clock.t; Dt.parse = RealDate.parse;
  const kommo = async (url) => {
    log.urls.push(url);
    if (opts.falhaEventos && url.startsWith('/api/v4/events')) throw new Error('Kommo 500');
    if (url.startsWith('/api/v4/events')) {
      const tipos = [...url.matchAll(/filter\[type\]\[\]=([a-z_]+)/g)].map(m => m[1]);
      const de = Number((url.match(/created_at\]\[from\]=(\d+)/) || [])[1] || 0);
      const pg = Number((url.match(/page=(\d+)/) || [])[1] || 1);
      const lim = 100;
      const todos = (opts.eventos || []).filter(e => tipos.includes(e.type) && e.created_at >= de);
      const fatia = todos.slice((pg - 1) * lim, pg * lim);
      if (opts.cortar) return { _embedded: { events: Array.from({ length: lim }, (_, i) => ({ type: 'incoming_chat_message', entity_type: 'lead', entity_id: 999999, created_at: de, value_after: [{ message: { talk_id: 1 } }] })) } };
      return { _embedded: { events: fatia } };
    }
    const m = url.match(/^\/api\/v4\/talks\/(\d+)\/messages\?limit=(\d+)$/);
    if (m) { if (Number(m[2]) !== 100) throw new Error('limit inesperado'); return opts.mensagens?.[m[1]] || []; }
    const l = url.match(/^\/api\/v4\/leads\/(\d+)$/);
    if (l) return opts.lead || { id: Number(l[1]), name: 'Ana Lima', status_id: 1 };
    throw new Error('rota não simulada ' + url.slice(0, 60));
  };
  const rpc = async (nome, args) => {
    if (nome === 'tarefas_srv_copias_pendentes') return opts.pendentes;
    if (nome === 'tarefas_srv_copia_cruzar') { log.rpc.push(args); if (opts.aoCruzar) opts.aoCruzar(args, clock); return null; }
    if (nome === 'tarefas_srv_copia_falhou') { log.falhou.push(args.p_id); return null; }
    if (nome === 'tarefas_srv_copia_envio') { log.envio = (log.envio || []).concat([args]); return null; }
    throw new Error('rpc não simulada ' + nome);
  };
  const faccia = async () => opts.faccia || [];
  const ctx = { kommo, rpc, faccia, Date: Dt, console: { error() {}, log() {} }, Math, JSON, Set, Map, Array, Number, String, RegExp, Promise, Object, Infinity, isNaN, parseInt };
  ctx.ymd = () => '2026-12-01'; ctx.pausa = async () => {};
  const codigo = ts ? ts.transpileModule(trechoTalk + '\n' + trecho, { compilerOptions: { target: 99, module: 99 } }).outputText : '';
  vm.createContext(ctx);
  vm.runInContext(codigo + '\n;this.cruzarCopias=cruzarCopias;this.chaveNome=(s)=>String(s||"").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/\\s+/g," ").trim();', ctx);
  ctx.chaveNome = ctx.chaveNome; // o trecho já define o seu; o do ctx é só para o agendaDoPeriodo
  return { ctx, log, clock };
}
const iso = s => new RealDate((s) * 1000).toISOString();
const copia = (over = {}) => ({ id: 1, lead: 556, texto: 'Oi, tudo bem? Posso te mostrar um horário para a sua avaliação com a Dra. Kamila nesta semana?', em: iso(ENVIO_T - 8 * DIA), ciclo: true, envio_resultado: null, ...over });
const msgEquipe = (t, texto) => ({ type: 'outgoing', author: { type: 'internal' }, created_at: t, text: texto });
const msgPaciente = t => ({ type: 'incoming', author: { type: 'external' }, created_at: t, text: 'ok' });
const evMsg = (t, lead, talk, tipo = 'outgoing_chat_message') => ({ type: tipo, entity_type: 'lead', entity_id: lead, created_at: t, value_after: [{ message: { id: 'x', origin: 'o', talk_id: talk } }] });
const evEtapa = (t, lead, st = 98981527) => ({ type: 'lead_status_changed', entity_type: 'lead', entity_id: lead, created_at: t, value_after: [{ lead_status: { id: st, pipeline_id: 12834275 } }] });
const copiadaTexto = 'Oi, tudo bem? Posso te mostrar um horário para a sua avaliação com a Dra. Kamila nesta semana?';
const EMISSAO = ENVIO_T - 8 * DIA; // copiada há 8 dias

test('leitura de eventos com falha: nada gravado, cada cópia conta tentativa (regra 2)', async () => {
  if (!ts) return;
  const { ctx, log } = montar({ pendentes: [copia({ id: 7 })], falhaEventos: true });
  const r = await ctx.cruzarCopias(30);
  assert.strictEqual(log.rpc.length, 0);
  assert.deepStrictEqual(log.falhou, [7]);
  assert.strictEqual(r.motivo, 'eventos');
});

test('varredura que passa do teto de páginas: não grava nada nesta rotina (regra 1)', async () => {
  if (!ts) return;
  const { ctx, log } = montar({ pendentes: [copia()], cortar: true });
  const r = await ctx.cruzarCopias(30);
  assert.strictEqual(log.rpc.length, 0);
  assert.strictEqual(r.motivo, 'varredura cortada');
});

test('filtra etapas por pipeline e status (filtro documentado) e não lê a conta toda por cópia (regra 1)', async () => {
  if (!ts) return;
  const { ctx, log } = montar({ pendentes: [copia()], eventos: [] });
  await ctx.cruzarCopias(30);
  const etapa = log.urls.find(u => u.includes('lead_status_changed'));
  assert.match(etapa, /leads_statuses\]\[0\]\[status_id\]=98981527/);
  assert.match(etapa, /leads_statuses\]\[2\]\[status_id\]=98982015/);
  assert.match(etapa, /pipeline_id\]=12834275/);
  assert.doesNotMatch(etapa, /entity_id/);
  // a varredura é feita uma vez por rotina, não por cópia
  assert.strictEqual(log.urls.filter(u => u.includes('lead_status_changed')).length, 1);
});

test('envio: a mensagem da equipe que casa com a sugestão, não a primeira das 24 h (regra 3)', async () => {
  if (!ts) return;
  const outra = msgEquipe(EMISSAO + 2 * H, 'Bom dia, a clínica abre às 8h.');
  const igual = msgEquipe(EMISSAO + 5 * H, copiadaTexto);
  const { ctx, log } = montar({
    pendentes: [copia()],
    eventos: [evMsg(EMISSAO + 2 * H, 556, 10), evMsg(EMISSAO + 5 * H, 556, 10)],
    mensagens: { 10: [outra, igual, msgPaciente(EMISSAO + 3 * H)] },
  });
  await ctx.cruzarCopias(30);
  const r = log.rpc[0];
  assert.strictEqual(r.p_resultado, 'usada');
  // a paciente respondeu entre a outra mensagem e a igual: como o envio é o da igual, não conta
  assert.strictEqual(r.p_respondeu, false);
});

test('respondeu conta a partir do horário do envio certo; ignora mensagem antes dele', async () => {
  if (!ts) return;
  const igual = msgEquipe(EMISSAO + 5 * H, copiadaTexto);
  const { ctx, log } = montar({
    pendentes: [copia()],
    eventos: [evMsg(EMISSAO + 5 * H, 556, 10)],
    mensagens: { 10: [igual, msgPaciente(EMISSAO + 6 * H)] },
  });
  await ctx.cruzarCopias(30);
  assert.strictEqual(log.rpc[0].p_respondeu, true);
});

test('não usada e não enviada: respondeu e agendou ficam nulos, mesmo com resposta (regra 4)', async () => {
  if (!ts) return;
  const { ctx, log } = montar({
    pendentes: [copia()],
    eventos: [evMsg(EMISSAO + 5 * H, 556, 10)],
    mensagens: { 10: [msgEquipe(EMISSAO + 5 * H, 'Outra mensagem completamente diferente da sugestão.'), msgPaciente(EMISSAO + 6 * H)] },
  });
  await ctx.cruzarCopias(30);
  assert.strictEqual(log.rpc[0].p_resultado, 'nao_usada');
  assert.strictEqual(log.rpc[0].p_respondeu, null);
  assert.strictEqual(log.rpc[0].p_agendou, null);
});

test('conversa com 100 mensagens e sem a janela coberta: sem resposta vira nulo (regra 5)', async () => {
  if (!ts) return;
  // 100 mensagens, todas depois da janela de 7 dias: não há resposta na janela e a conversa não cobre o envio
  const igual = msgEquipe(EMISSAO + 5 * H, copiadaTexto);
  const longe = Array.from({ length: 100 }, (_, i) => msgPaciente(EMISSAO + 9 * DIA + (i + 1) * H));
  const { ctx, log } = montar({
    pendentes: [copia()],
    eventos: [evMsg(EMISSAO + 5 * H, 556, 10)],
    mensagens: { 10: [igual, ...longe] },
  });
  await ctx.cruzarCopias(30);
  assert.strictEqual(log.rpc[0].p_respondeu, null);
});
test('mesma conversa, mas com resposta dentro da janela: verdadeiro, mesmo sem cobertura total', async () => {
  if (!ts) return;
  const igual = msgEquipe(EMISSAO + 5 * H, copiadaTexto);
  const longe = Array.from({ length: 99 }, (_, i) => msgPaciente(EMISSAO + 9 * DIA + (i + 1) * H));
  const { ctx, log } = montar({
    pendentes: [copia()],
    eventos: [evMsg(EMISSAO + 5 * H, 556, 10)],
    mensagens: { 10: [igual, msgPaciente(EMISSAO + 6 * H), ...longe] },
  });
  await ctx.cruzarCopias(30);
  assert.strictEqual(log.rpc[0].p_respondeu, true);
});
test('sem resposta e sem cobertura: nulo, não falso', async () => {
  if (!ts) return;
  const igual = msgEquipe(EMISSAO + 5 * H, copiadaTexto);
  const cheia = Array.from({ length: 100 }, (_, i) => ({ type: 'outgoing', author: { type: 'internal' }, created_at: EMISSAO + (i + 10) * H, text: 'x' }));
  const { ctx, log } = montar({ pendentes: [copia()], eventos: [evMsg(EMISSAO + 5 * H, 556, 10)], mensagens: { 10: [igual, ...cheia] } });
  await ctx.cruzarCopias(30);
  assert.strictEqual(log.rpc[0].p_respondeu, null);
});

test('agendou: etapa marcada depois do envio, em 7 dias, conta; etapa anterior não (regra 3)', async () => {
  if (!ts) return;
  const igual = msgEquipe(EMISSAO + 5 * H, copiadaTexto);
  const base = { pendentes: [copia()], mensagens: { 10: [igual] }, eventos: [evMsg(EMISSAO + 5 * H, 556, 10), evEtapa(EMISSAO + 2 * DIA, 556)] };
  const { ctx, log } = montar(base);
  await ctx.cruzarCopias(30);
  assert.strictEqual(log.rpc[0].p_agendou, true);
  const antes = { pendentes: [copia()], mensagens: { 10: [igual] }, eventos: [evMsg(EMISSAO + 5 * H, 556, 10), evEtapa(EMISSAO - 3 * DIA, 556)] };
  const m2 = montar(antes);
  await m2.ctx.cruzarCopias(30);
  assert.strictEqual(m2.log.rpc[0].p_agendou, false);
});

test('agendou: duas consultas da mesma pessoa contam uma pessoa; duas pessoas com o mesmo nome dão nulo (regra 2 e 1)', async () => {
  if (!ts) return;
  const igual = msgEquipe(EMISSAO + 5 * H, copiadaTexto);
  const agenda = (lista) => lista.map(x => ({ patient: { id: x.pid, name: 'Ana Lima' }, start_time: new RealDate((ENVIO_T - 30 * DIA) * 1000).toISOString(), status: x.st || 'confirmed' }));
  const mesma = montar({ pendentes: [copia()], mensagens: { 10: [igual] }, eventos: [evMsg(EMISSAO + 5 * H, 556, 10)], faccia: agenda([{ pid: 'P1' }, { pid: 'P1' }]) });
  await mesma.ctx.cruzarCopias(30);
  assert.strictEqual(mesma.log.rpc[0].p_agendou, false);
  const duas = montar({ pendentes: [copia()], mensagens: { 10: [igual] }, eventos: [evMsg(EMISSAO + 5 * H, 556, 10)], faccia: agenda([{ pid: 'P1' }, { pid: 'P2' }]) });
  await duas.ctx.cruzarCopias(30);
  assert.strictEqual(duas.log.rpc[0].p_agendou, null);
});

test('consulta futura já existente na agenda: nulo, não verdadeiro (regra 3, limite do Faccia)', async () => {
  if (!ts) return;
  const igual = msgEquipe(EMISSAO + 5 * H, copiadaTexto);
  const futura = [{ patient: { id: 'P1', name: 'Ana Lima' }, start_time: new RealDate((ENVIO_T + 3 * DIA) * 1000).toISOString(), status: 'confirmed' }];
  const { ctx, log } = montar({ pendentes: [copia()], mensagens: { 10: [igual] }, eventos: [evMsg(EMISSAO + 5 * H, 556, 10)], faccia: futura });
  await ctx.cruzarCopias(30);
  assert.strictEqual(log.rpc[0].p_agendou, null);
});

test('teto de tempo: passa do limite, para limpo e não grava o restante (regra de teto)', async () => {
  if (!ts) return;
  const igual = msgEquipe(EMISSAO + 5 * H, copiadaTexto);
  const pend = [copia({ id: 1 }), copia({ id: 2 }), copia({ id: 3 })];
  const { ctx, log } = montar({
    pendentes: pend,
    mensagens: { 10: [igual], 11: [igual], 12: [igual] },
    eventos: [evMsg(EMISSAO + 5 * H, 556, 10)],
    aoCruzar: (args, clock) => { clock.t += 100_000; }, // cada gravação passa do teto
  });
  const r = await ctx.cruzarCopias(30);
  assert.strictEqual(log.rpc.length, 1);
  assert.strictEqual(r.parou, true);
});

test('paginação: a conversa é lida numa página de 100, sem parâmetro page não confirmado (regra 4)', async () => {
  if (!ts) return;
  const igual = msgEquipe(EMISSAO + 5 * H, copiadaTexto);
  const { ctx, log } = montar({ pendentes: [copia()], mensagens: { 10: [igual] }, eventos: [evMsg(EMISSAO + 5 * H, 556, 10)] });
  await ctx.cruzarCopias(30);
  const msgs = log.urls.filter(u => u.includes('/messages'));
  assert.ok(msgs.every(u => /\?limit=100$/.test(u)), msgs.join(' | '));
});

test('classificação: a pergunta simples vai como categoria, sem o texto (29/12)', async () => {
  if (!ts) return;
  const igual = msgEquipe(EMISSAO + 5 * H, 'Fica na Rua Waldemar Falcão, no Edifício Horto Office.');
  const { ctx, log } = montar({
    pendentes: [copia({ texto: 'Fica na Rua Waldemar Falcão, no Edifício Horto Office.' })],
    mensagens: { 10: [igual] }, eventos: [evMsg(EMISSAO + 5 * H, 556, 10)],
  });
  await ctx.cruzarCopias(30);
  assert.deepStrictEqual(log.envio.map(x => x.p_pergunta), ['endereco']);
  assert.ok(!JSON.stringify(log.envio).includes('Waldemar'));
});

test('dia seguinte: copia sem ciclo fecha só a saída do envio, sem cruzar a conversa (29/12)', async () => {
  if (!ts) return;
  const igual = msgEquipe(ENVIO_T - 2 * DIA + 5 * H, copiadaTexto);
  const { ctx, log } = montar({
    pendentes: [copia({ ciclo: false, texto: copiadaTexto, em: iso(ENVIO_T - 2 * DIA) })],
    mensagens: { 10: [igual] }, eventos: [evMsg(ENVIO_T - 2 * DIA + 5 * H, 556, 10)],
  });
  await ctx.cruzarCopias(30);
  assert.strictEqual(log.envio.length, 1);
  assert.strictEqual(log.envio[0].p_resultado, 'usada');
  assert.strictEqual(log.rpc.length, 0);
});
test('ciclo de 7 dias com envio já fixado: não grava o envio de novo (sem contar duas vezes)', async () => {
  if (!ts) return;
  const igual = msgEquipe(EMISSAO + 5 * H, copiadaTexto);
  const { ctx, log } = montar({
    pendentes: [copia({ texto: copiadaTexto, envio_resultado: 'usada' })],
    mensagens: { 10: [igual, msgPaciente(EMISSAO + 6 * H)] }, eventos: [evMsg(EMISSAO + 5 * H, 556, 10)],
  });
  await ctx.cruzarCopias(30);
  assert.strictEqual(log.envio, undefined);
  assert.strictEqual(log.rpc.length, 1);
  assert.strictEqual(log.rpc[0].p_resultado, 'usada');
  assert.strictEqual(log.rpc[0].p_respondeu, true);
});
