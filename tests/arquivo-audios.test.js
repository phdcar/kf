// Arquivo dos áudios (28/12): Kommo, Storage, OpenAI e banco simulados. Uso: node tests/arquivo-audios.test.js
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(process.env.KF_FUNCAO || path.join(__dirname, '..', 'supabase/functions/kf-tarefas/index.ts'), 'utf8');  // KF_FUNCAO: testar outra versão (ex.: a do 839baa8)
const bloco = src.slice(src.indexOf('// BEGIN arquivo-audios'), src.indexOf('// END arquivo-audios'));
const LINK = 'https://drive-c.kommo.com/secreto-123';
const leituraBloco = src.slice(src.indexOf('// BEGIN leitura-recebido'), src.indexOf('// END leitura-recebido'));
const textoParaCache = new Function(`${leituraBloco}; return textoParaCache;`)();  // o mesmo tratamento do cache


function montar(o = {}) {
  const log = { rpc: [], storage: [], kommo: [] };
  const fila = new Map(), audios = new Map(), excluidas = new Set();
  const msgs = o.msgs || {};                  // talk -> [mensagens]
  const eventos = o.eventos || [];
  const rpc = async (fn, c) => {
    log.rpc.push([fn, c]);
    switch (fn) {
      case 'tarefas_srv_arquivo_enfileirar': for (const i of c.p_itens) if (!audios.has(i.msg_id) && !excluidas.has(i.talk_id) && !fila.has(i.msg_id)) fila.set(i.msg_id, { ...i, tentativas: 0, motivo: null }); return null;
      case 'tarefas_srv_arquivo_proximos': return [...fila.values()].filter(x => !x.motivo).sort((a, b) => a.criado - b.criado).slice(0, c.p_limite).map(x => ({ msg_id: x.msg_id, talk_id: x.talk_id, criado: x.criado, tentativas: x.tentativas }));
      case 'tarefas_srv_arquivo_falhou': { const x = fila.get(c.p_msg_id); x.tentativas++; if (x.tentativas >= 5) x.motivo = c.p_motivo; return x.tentativas; }
      case 'tarefas_srv_arquivo_desistir': fila.get(c.p_msg_id).motivo = c.p_motivo; return null;
      case 'tarefas_srv_arquivo_concluir': fila.delete(c.p_msg_id); audios.set(c.p_msg_id, { talk: c.p_talk, caminho: c.p_caminho, texto: c.p_texto || null, tentativas_texto: 0 }); return null;
      case 'tarefas_srv_audios_completar_texto': return 0;
      case 'tarefas_srv_audios_sem_texto': return [...audios].filter(([, v]) => !v.texto && v.tentativas_texto < 5).map(([id, v]) => ({ msg_id: id, talk_id: v.talk, caminho: v.caminho }));
      case 'tarefas_srv_audios_texto': { const v = audios.get(c.p_msg_id); if (c.p_texto) v.texto = c.p_texto; else v.tentativas_texto++; return v.tentativas_texto; }
      case 'tarefas_srv_audios_remover': for (const id of c.p_msg_ids) audios.delete(id); return c.p_msg_ids.length;
      case 'tarefas_srv_audios_da_conversa': return [...audios].filter(([, v]) => v.talk === c.p_talk).map(([id, v]) => ({ msg_id: id, caminho: v.caminho }));
      case 'tarefas_srv_audios_vencidos': return [...audios].filter(([, v]) => v.vencido).map(([id, v]) => ({ msg_id: id, caminho: v.caminho }));
      case 'tarefas_srv_conversa_excluir': excluidas.add(c.p_talk); for (const [id, x] of fila) if (x.talk_id === c.p_talk) fila.delete(id); return 1;
      case 'tarefas_srv_conversas_excluidas_lista': return [...excluidas];
      case 'tarefas_srv_cron_valido': return true;
      default: throw new Error('rpc desconhecida ' + fn);
    }
  };
  const storage = o.storage || new Map();
  const fetch = async (url, op = {}) => {
    if (url.includes('api.openai.com')) {
      log.storage.push(['openai']);
      const st = o.openai || 'ok';
      if (st !== 'ok') return { ok: false, status: st, body: { cancel() {} }, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ text: st === 'semtexto' ? '' : (o.textoOpenai || 'olá, quero saber o valor') }) };
    }
    const caminho = url.split('/audios-kf/')[1];
    if (url.includes('drive-c.kommo.com') || url.includes('storage.googleapis.com')) {
      log.storage.push(['baixou']);
      if (o.baixa === 'erro') return { ok: false, status: 500, body: { cancel() {} } };
      if (o.baixa === 'grande') return { ok: true, status: 200, headers: new Map([['content-length', '9000000']]), body: { cancel() {} } };
      return { ok: true, status: 200, headers: new Map([['content-length', '3'], ['content-type', 'audio/ogg']]), body: { cancel() {} }, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
    }
    if (op.method === 'POST') { if (o.upload === 'erro') return { ok: false, status: 500 }; storage.set(caminho, op.body); log.storage.push(['subiu']); return { ok: true, status: 200 }; }
    if (op.method === 'DELETE') {
      if ((o.apagar || {})[caminho]) { const r = (o.apagar || {})[caminho]; return { ok: false, status: r.status, text: async () => r.corpo || '' }; }
      storage.delete(caminho); log.storage.push(['apagou']); return { ok: true, status: 200, text: async () => '' };
    }
    // GET do objeto (texto)
    if (storage.has(caminho)) return { ok: true, status: 200, headers: new Map([['content-type', 'audio/ogg']]), arrayBuffer: async () => storage.get(caminho).buffer };
    return { ok: false, status: 404 };
  };
  const kommo = async (p) => {
    log.kommo.push(p);
    if (p.startsWith('/api/v4/talks/')) { const t0 = Number(p.match(/talks\/(\d+)/)[1]); if (o.lerErro && o.lerErro[t0]) throw new Error('Kommo ' + p.split('?')[0] + ': ' + o.lerErro[t0]); }
    if (p.startsWith('/api/v4/events')) { const pg = Number(new URL('http://x' + p).searchParams.get('page')); const pedaco = eventos.slice((pg - 1) * 100, pg * 100); return { _embedded: { events: pedaco } }; }
    const t = Number(p.match(/talks\/(\d+)/)[1]);
    return { _embedded: { messages: msgs[t] || [] } };
  };
  const cacheTranscricao = async () => null;
  const transcrever = async () => null;  // a função do arquivo usa transcreverArquivo (com status), testada pelo fetch da OpenAI
  const talkDoEvento = (e) => e.talk;
  const env = (k) => (k === 'OPENAI_API_KEY' ? (o.semOpenAI ? '' : 'chave') : '');
  const f = new Function('rpc', 'fetch', 'vfetch', 'kommo', 'URL_DB', 'SRK', 'KOMMO', 'AUDIO_HOSTS', 'AUDIO_TIMEOUT_MS', 'OPENAI_MODELO', 'FormData', 'Blob', 'cacheTranscricao', 'transcrever', 'talkDoEvento', 'env', 'textoParaCache', 'console',
    `${bloco}; return { enfileirarAudios, arquivarFila, apagarCaminhos, descartarAudios, apagarConversa, cargaAudios, ARQUIVO_POR_PASSADA };`);
  const api = f(rpc, fetch, fetch, kommo, 'https://x.supabase.co', 'chave', 'https://kfclnc979.kommo.com', ['drive-c.kommo.com', 'storage.googleapis.com'], 12000, 'gpt-transcribe', FormData, Blob, cacheTranscricao, transcrever, talkDoEvento, env, textoParaCache, { error() {} });
  return { ...api, log, fila, audios, excluidas, storage };
}

const voz = (id, t = 1767000000, extra = {}) => ({ id, message_type: 'voice', created_at: t, type: 'incoming', author: { type: 'external' }, attachment: { link: LINK + '/' + id }, ...extra });
const texto = (id, t = 1767000000) => ({ id, message_type: 'text', created_at: t, type: 'incoming', author: { type: 'external' } });

(async () => {
  // 1. na leitura, só a voz entra na fila, sem link
  let s = montar();
  await s.enfileirarAudios(42, [voz('v1'), texto('t1')]);
  assert.strictEqual(s.fila.size, 1);
  assert.ok(!JSON.stringify(s.log.rpc).includes('https'), 'nenhum link em registro');

  // 2. arquiva com caminho sem dado pessoal e com a transcrição
  s = montar({ msgs: { 42: [voz('v1')] } });
  await s.enfileirarAudios(42, [voz('v1')]);
  let r = await s.arquivarFila(40000);
  assert.strictEqual(r.arquivados, 1);
  assert.ok(/^\d{4}-\d{2}-\d{2}\/42\/v1$/.test(s.audios.get('v1').caminho), s.audios.get('v1').caminho);
  assert.strictEqual(s.audios.get('v1').texto, 'olá, quero saber o valor');
  assert.strictEqual(s.fila.size, 0, 'concluído sai da fila');

  // 3. falha de download: conta tentativa, não some e não para a passada
  s = montar({ baixa: 'erro', msgs: { 7: [voz('v2', 1767000000)] } });
  await s.enfileirarAudios(7, [voz('v2')]);
  r = await s.arquivarFila(40000);
  assert.strictEqual(r.falharam, 1);
  assert.strictEqual(s.fila.get('v2').tentativas, 1, 'com tentativa contada');
  assert.strictEqual(s.audios.size, 0);

  // 4. cinco falhas: desiste com motivo, sem link
  for (let i = 0; i < 4; i++) await s.arquivarFila(40000);
  assert.strictEqual(s.fila.get('v2').motivo, 'download 500');
  assert.ok(!String(s.fila.get('v2').motivo).includes('http'));

  // 5. acima do limite: desiste na hora, com motivo
  s = montar({ baixa: 'grande', msgs: { 8: [voz('v3')] } });
  await s.enfileirarAudios(8, [voz('v3')]);
  r = await s.arquivarFila(40000);
  assert.strictEqual(r.desistiram, 1);
  assert.strictEqual(s.fila.get('v3').motivo, 'acima de 5 MB');

  // 6. upload falhou: tentativa, sem linha
  s = montar({ upload: 'erro', msgs: { 9: [voz('v4')] } });
  await s.enfileirarAudios(9, [voz('v4')]);
  r = await s.arquivarFila(40000);
  assert.strictEqual(r.falharam, 1);
  assert.strictEqual(s.audios.size, 0);

  // 7. orçamento de tempo: zero não baixa nada e não lança
  s = montar({ msgs: { 10: [voz('v5')] } });
  await s.enfileirarAudios(10, [voz('v5')]);
  r = await s.arquivarFila(-1);  // sem tempo nenhum
  assert.strictEqual(r.arquivados, 0);
  assert.strictEqual(s.log.storage.filter(x => x[0] === 'baixou').length, 0);

  // 8. filtro antes do corte: em lote, pega 10 e deixa o resto na fila
  const muitas = Array.from({ length: 15 }, (_, i) => voz('w' + i, 1767000000 + i));
  s = montar({ msgs: { 11: muitas } });
  await s.enfileirarAudios(11, muitas);
  r = await s.arquivarFila(40000);
  assert.strictEqual(r.arquivados, 10);
  assert.strictEqual(s.fila.size, 5, 'o resto fica para a próxima passada');

  // 9. OpenAI fora: arquiva mesmo assim, e o texto tenta depois, sem perder o áudio
  s = montar({ semOpenAI: true, msgs: { 12: [voz('x1')] } });
  await s.enfileirarAudios(12, [voz('x1')]);
  r = await s.arquivarFila(40000);
  assert.strictEqual(r.arquivados, 1);
  assert.strictEqual(s.audios.get('x1').texto, null);
  assert.ok(s.storage.size === 1, 'o áudio está no Storage');

  // 10. texto depois: transcreve a partir do Storage, sem link; sem resposta conta tentativa
  s = montar({ msgs: { 13: [voz('y1')] } });
  await s.enfileirarAudios(13, [voz('y1')]);
  await s.arquivarFila(40000);
  s.audios.get('y1').texto = null;
  await s.arquivarFila(40000);
  assert.strictEqual(s.audios.get('y1').texto, 'olá, quero saber o valor');
  s = montar({ openai: 'semtexto', msgs: { 14: [voz('z1')] } });
  await s.enfileirarAudios(14, [voz('z1')]);
  await s.arquivarFila(40000);
  s.audios.get('z1').texto = null;
  await s.arquivarFila(40000);
  assert.strictEqual(s.audios.get('z1').tentativas_texto, 2, 'cada passada sem texto conta uma tentativa');

  // 11. apagar: NoSuchKey (400 com corpo) e 404 contam como removido; erro de verdade mantém a linha
  s = montar({ apagar: { 'a/1': { status: 400, corpo: '{"error":"not_found","message":"Object not found"}' }, 'a/2': { status: 404 }, 'a/3': { status: 500 } } });
  s.audios.set('m1', { talk: 5, caminho: 'a/1', vencido: true }); s.audios.set('m2', { talk: 5, caminho: 'a/2', vencido: true }); s.audios.set('m3', { talk: 5, caminho: 'a/3', vencido: true });
  let d = await s.descartarAudios(0);
  assert.deepStrictEqual({ apagados: d.apagados, falhou: d.falhou }, { apagados: 2, falhou: 1 });
  assert.ok(s.audios.has('m3') && !s.audios.has('m1') && !s.audios.has('m2'));

  // 12. apagar conversa: excluir primeiro; com falha, a linha fica e a conversa segue excluída; a segunda chamada repete
  s = montar({ apagar: { 'c/1': { status: 500 } } });
  s.audios.set('n1', { talk: 77, caminho: 'c/1' }); s.audios.set('n2', { talk: 77, caminho: 'c/2' });
  s.fila.set('n3', { msg_id: 'n3', talk_id: 77, criado: 1, tentativas: 0, motivo: null });
  let ap = await s.apagarConversa(77);
  assert.strictEqual(ap.falhou, 1);
  assert.ok(s.excluidas.has(77), 'excluída já na primeira chamada');
  assert.strictEqual(s.fila.has('n3'), false, 'fila da conversa sai');
  assert.ok(s.audios.has('n1') && !s.audios.has('n2'));
  ap = await s.apagarConversa(77);
  assert.ok(s.audios.has('n1'), 'continua falhando enquanto o Storage recusar');
  // a aquecer não lê conversa excluída: a lista do banco a marca

  // 13. carga: só enfileira o período e pula as excluídas; devolve o ponto
  const ev = [{ talk: 20 }, { talk: 21 }, { talk: 22 }];
  s = montar({ eventos: ev, msgs: { 20: [voz('p1', 1767000000)], 21: [voz('p2', 1700000000)], 22: [voz('p3', 1767000100)] } });
  s.excluidas.add(22);
  const c = await s.cargaAudios({ de: '2025-12-29', ate: '2025-12-31' });
  assert.strictEqual(c.pronto, true);
  assert.ok(s.fila.has('p1') && !s.fila.has('p2') && !s.fila.has('p3'), 'período e excluídas');

  // 14. nenhum link aparece em nenhuma chamada ao banco
  assert.ok(!JSON.stringify(s.log.rpc).includes('https'));

  // 15. leitura da conversa com 401 ou 5xx: não conta, e a passada para
  s = montar({ lerErro: { 30: 401 }, msgs: { 30: [voz('k1')] } });
  await s.enfileirarAudios(30, [voz('k1')]);
  r = await s.arquivarFila(40000);
  assert.strictEqual(s.fila.get('k1').tentativas, 0, '401 não conta');
  assert.strictEqual(s.fila.get('k1').motivo, null);
  s = montar({ lerErro: { 31: 503 }, msgs: { 31: [voz('k2')] } });
  await s.enfileirarAudios(31, [voz('k2')]);
  await s.arquivarFila(40000);
  assert.strictEqual(s.fila.get('k2').tentativas, 0, '5xx não conta');

  // 16. leitura com 404 (ou outro 4xx): conta com o motivo da leitura, não o de mensagem sumida
  s = montar({ lerErro: { 32: 404 }, msgs: { 32: [voz('k3')] } });
  await s.enfileirarAudios(32, [voz('k3')]);
  await s.arquivarFila(40000);
  assert.strictEqual(s.fila.get('k3').tentativas, 1);
  assert.strictEqual(s.fila.get('k3').motivo, null, 'conta, mas ainda não desiste');
  assert.ok(String(s.log.rpc.find(x => x[0] === 'tarefas_srv_arquivo_falhou' && x[1].p_msg_id === 'k3')[1].p_motivo).startsWith('leitura da conversa 404'));

  // 17. OpenAI com 429 (crédito) ou 401 (chave): para o texto e não conta tentativa
  s = montar({ openai: 429, msgs: { 33: [voz('o1')] } });
  await s.enfileirarAudios(33, [voz('o1')]);
  await s.arquivarFila(40000);
  assert.strictEqual(s.audios.get('o1').texto, null);
  assert.strictEqual(s.audios.get('o1').tentativas_texto, 0, '429 não conta');
  // 18. OpenAI com 500: conta a tentativa
  s = montar({ openai: 500, msgs: { 34: [voz('o2')] } });
  await s.enfileirarAudios(34, [voz('o2')]);
  await s.arquivarFila(40000);
  assert.strictEqual(s.audios.get('o2').tentativas_texto, 1, '500 conta');

  // 19. telefone e CPF ditados no áudio não chegam ao arquivo (o texto passa pelo mesmo filtro do cache)
  s = montar({ textoOpenai: 'meu telefone é 71 99999-1234 e o CPF 123.456.789-09', msgs: { 60: [voz('ditado')] } });
  await s.enfileirarAudios(60, [voz('ditado')]);
  await s.arquivarFila(40000);
  const guardado = s.audios.get('ditado').texto;
  assert.ok(guardado && !/\d{7,}/.test(guardado) && !/\d{3}\.\d{3}/.test(guardado), 'número ditado não fica: ' + guardado);
  assert.ok(guardado.includes('[número]'));

  console.log('arquivo-audios: ok');
})().catch(e => { console.error(e); process.exit(1); });
