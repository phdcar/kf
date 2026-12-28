// Arquivo dos áudios (28/12): Kommo, Storage e banco simulados. Uso: node tests/arquivo-audios.test.js
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'supabase/functions/kf-tarefas/index.ts'), 'utf8');
const bloco = src.slice(src.indexOf('// BEGIN arquivo-audios'), src.indexOf('// END arquivo-audios'));

function montar({ falhaUpload = false, falhaApagar = [], baixa = true, transcricao = null } = {}) {
  const banco = { audios: new Map(), cache: 0, chamadas: [] };
  const storage = new Map();   // caminho -> bytes
  const rpc = async (fn, corpo) => {
    banco.chamadas.push(fn);
    if (fn === 'tarefas_srv_audios_existentes') return [...corpo.p_ids].filter(id => banco.audios.has(id));
    if (fn === 'tarefas_srv_audios_guardar') { if (!banco.audios.has(corpo.p_msg_id)) banco.audios.set(corpo.p_msg_id, { talk: corpo.p_talk, caminho: corpo.p_caminho, texto: corpo.p_texto }); return null; }
    if (fn === 'tarefas_srv_audios_vencidos') return [...banco.audios].filter(([, v]) => v.vencido).map(([id, v]) => ({ msg_id: id, caminho: v.caminho }));
    if (fn === 'tarefas_srv_audios_da_conversa') return [...banco.audios].filter(([, v]) => v.talk === corpo.p_talk).map(([id, v]) => ({ msg_id: id, caminho: v.caminho }));
    if (fn === 'tarefas_srv_audios_remover') { for (const id of corpo.p_msg_ids) banco.audios.delete(id); return corpo.p_msg_ids.length; }
    if (fn === 'tarefas_srv_conversas_apagar') { banco.cache++; return 1; }
    throw new Error('rpc desconhecida ' + fn);
  };
  const fetch = async (url, op = {}) => {
    const caminho = url.split('/audios-kf/')[1];
    if (op.method === 'POST') {
      if (falhaUpload) return { ok: false, status: 500 };
      storage.set(caminho, op.body); return { ok: true, status: 200 };
    }
    if (op.method === 'DELETE') {
      if (falhaApagar.includes(caminho)) return { ok: false, status: 500 };
      storage.delete(caminho); return { ok: true, status: 200 };
    }
    throw new Error('fetch inesperado');
  };
  const baixarAudio = async () => (baixa ? { bytes: new Uint8Array([1, 2, 3]), tipo: 'audio/ogg', grande: false } : null);
  const cacheTranscricao = async () => transcricao;
  const { arquivarAudios, descartarAudios, apagarConversa } = new Function(
    'rpc', 'fetch', 'URL_DB', 'SRK', 'baixarAudio', 'cacheTranscricao', 'console',
    `${bloco}; return { arquivarAudios, descartarAudios, apagarConversa };`
  )(rpc, fetch, 'https://x.supabase.co', 'chave', baixarAudio, cacheTranscricao, { error() {} });
  return { banco, storage, arquivarAudios, descartarAudios, apagarConversa };
}

const T = 1767000000;  // segundos (dezembro de 2025, em UTC)
const voz = (id, extra = {}) => ({ id, message_type: 'voice', created_at: T, attachment: { link: 'https://drive-c.kommo.com/x' }, type: 'incoming', ...extra });
const texto = (id) => ({ id, message_type: 'text', created_at: T, type: 'incoming' });

(async () => {
  // arquiva só voz, com o caminho sem dado pessoal, e guarda a transcrição quando existe
  let s = montar({ transcricao: 'oi, quero saber o valor' });
  let n = await s.arquivarAudios(42, [voz('m1'), texto('t1')]);
  assert.strictEqual(n, 1);
  assert.ok(s.banco.audios.has('m1') && !s.banco.audios.has('t1'));
  const caminho = s.banco.audios.get('m1').caminho;
  assert.ok(/^\d{4}-\d{2}-\d{2}\/42\/m1$/.test(caminho), caminho);
  assert.strictEqual(s.banco.audios.get('m1').texto, 'oi, quero saber o valor');

  // repetir a passada não duplica nem envia de novo
  n = await s.arquivarAudios(42, [voz('m1')]);
  assert.strictEqual(n, 0);

  // falha de upload: não lança, não grava linha
  s = montar({ falhaUpload: true });
  n = await s.arquivarAudios(7, [voz('m2')]);
  assert.strictEqual(n, 0);
  assert.strictEqual(s.banco.audios.size, 0);

  // download recusado (host fora da lista): não grava, não lança
  s = montar({ baixa: false });
  assert.strictEqual(await s.arquivarAudios(7, [voz('m3')]), 0);

  // descarte: apaga no Storage e só então tira a linha; falha no Storage mantém a linha
  s = montar({ falhaApagar: ['2025-01-01/9/antigo2'] });
  s.banco.audios.set('antigo1', { talk: 9, caminho: '2025-01-01/9/antigo1', vencido: true });
  s.banco.audios.set('antigo2', { talk: 9, caminho: '2025-01-01/9/antigo2', vencido: true });
  s.banco.audios.set('novo', { talk: 9, caminho: '2026-12-20/9/novo', vencido: false });
  const d = await s.descartarAudios(365);
  assert.deepStrictEqual({ candidatos: d.candidatos, apagados: d.apagados, falhou: d.falhou }, { candidatos: 2, apagados: 1, falhou: 1 });
  assert.ok(!s.banco.audios.has('antigo1') && s.banco.audios.has('antigo2') && s.banco.audios.has('novo'));

  // apagar conversa: se algum áudio falhar, o texto do cache fica
  s = montar({ falhaApagar: ['2026-12-01/5/b'] });
  s.banco.audios.set('a', { talk: 5, caminho: '2026-12-01/5/a' });
  s.banco.audios.set('b', { talk: 5, caminho: '2026-12-01/5/b' });
  let r = await s.apagarConversa(5);
  assert.strictEqual(r.falhou, 1);
  assert.strictEqual(r.cache_apagado, 0);
  assert.strictEqual(s.banco.cache, 0);
  // tudo certo: apaga o cache também
  s = montar();
  s.banco.audios.set('a', { talk: 5, caminho: '2026-12-01/5/a' });
  r = await s.apagarConversa(5);
  assert.strictEqual(r.apagados, 1);
  assert.strictEqual(r.cache_apagado, 1);
  assert.strictEqual(s.banco.audios.size, 0);

  console.log('arquivo-audios: ok');
})().catch(e => { console.error(e); process.exit(1); });
