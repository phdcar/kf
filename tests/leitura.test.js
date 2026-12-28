// Leitura da mensagem recebida (27/12): o que segue para a IA é só o que a pessoa escreveu depois da última resposta da equipe.
// Dados inventados. Uso: node tests/leitura.test.js
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'supabase/functions/kf-tarefas/index.ts'), 'utf8');
const bloco = src.slice(src.indexOf('// BEGIN leitura-recebido'), src.indexOf('// END leitura-recebido'));
const { talkDoEvento, recebidoDe, semNumeros } = new Function(`${bloco}; return { talkDoEvento, recebidoDe, semNumeros };`)();
const mt = (t, type, text, autor, mt_, tr) => ({ created_at: t, type, text, message_type: mt_, author: { type: autor }, transcrito: tr });
const m = (t, type, text, autor = type === 'incoming' ? 'external' : 'internal', message_type = 'text') => ({ created_at: t, type, text, message_type, author: { type: autor } });

assert.strictEqual(talkDoEvento({ value_after: [{ message: { id: 'x', talk_id: 321 } }] }), 321);
assert.strictEqual(talkDoEvento({ value_after: [] }), 0);
assert.strictEqual(talkDoEvento({}), 0);

// vem do mais novo para o mais antigo: a ordem é refeita
let r = recebidoDe([m(30, 'incoming', 'mentoria, etc...'), m(20, 'incoming', 'Gostaria de saber sobre cursos'), m(10, 'outgoing', 'Que bom ter você aqui', 'bot')]);
assert.strictEqual(r.texto, 'Gostaria de saber sobre cursos\nmentoria, etc...');
assert.strictEqual(r.n, 2);

// só o que veio depois da última resposta de alguém da equipe; saudação de robô não corta
r = recebidoDe([m(10, 'incoming', 'Quanto custa?'), m(20, 'outgoing', 'A consulta é R$ 300'), m(30, 'outgoing', 'lembrete automático', 'bot'), m(40, 'incoming', 'Vou pensar')]);
assert.strictEqual(r.texto, 'Vou pensar');

// a equipe respondeu por último: nada a ler
assert.strictEqual(recebidoDe([m(10, 'incoming', 'oi'), m(20, 'outgoing', 'Olá')]).texto, '');

// telefone e CPF não seguem
assert.ok(!/\d{4}/.test(semNumeros('meu número é (71) 99999-1234 e CPF 123.456.789-09')));
assert.strictEqual(semNumeros('tenho 60 anos e quero 2 sessões'), 'tenho 60 anos e quero 2 sessões');

// só áudio: marcado como mídia, sem texto para responder
r = recebidoDe([m(10, 'incoming', '', 'external', 'voice')]);
assert.strictEqual(r.soMidia, true);
assert.strictEqual(recebidoDe([m(10, 'incoming', 'segue a foto'), m(11, 'incoming', '', 'external', 'picture')]).soMidia, false);

// áudio da paciente sem texto conta como não lido, mesmo misturado com texto (28/12, Carlos: nada sem ter lido)
assert.strictEqual(recebidoDe([m(10, 'incoming', '', 'external', 'voice')]).audio, 1);
assert.strictEqual(recebidoDe([m(10, 'incoming', 'quero saber o valor'), m(11, 'incoming', '', 'external', 'voice')]).audio, 1);
assert.strictEqual(recebidoDe([m(10, 'incoming', 'oi'), m(11, 'incoming', '', 'external', 'picture')]).audio, 0);
assert.strictEqual(recebidoDe([m(10, 'incoming', 'Vou pensar'), m(20, 'outgoing', 'Ouvi seu áudio', 'internal', 'voice')]).audio, 0);

// limite de tamanho: fica o fim da conversa
assert.ok(recebidoDe([m(10, 'incoming', 'a'.repeat(4000))]).texto.length <= 3000);  // limite de 3000 (28/12)

// o texto lido não vai para log nem para cache
assert.ok(!/console\.(log|error)\([^)]*lido\.texto/.test(src));
assert.ok(!/tarefas_srv_cache[^\n]*(lido\.texto|recebidoDe|lerRecebido)/.test(src));
console.log('leitura: ok');

// conversa real (28/12): mensagem de anúncio com caracteres invisíveis, robô no meio, depois a pergunta
{
  const r = recebidoDe([
    { created_at: 1, type: 'incoming', author: { type: 'external' }, text: 'O\ufeff\u200c\u200c\ufefflá, gostaria de saber mais sobre a consulta.' },
    { created_at: 2, type: 'outgoing', author: { type: 'bot' }, text: 'Mensagem automática' },
    { created_at: 3, type: 'incoming', author: { type: 'external' }, text: 'Gostaria de saber sobre cursos, mentoria, etc…' },
  ]);
  if (r.n !== 2 || !r.texto.startsWith('Olá, gostaria') || !r.texto.includes('cursos, mentoria') || /[\u200b-\u200f\ufeff]/.test(r.texto) || r.texto.includes('automática')) { console.error('FALHA: conversa real', r); process.exit(1); }
  console.log('ok: invisíveis removidos e robô não corta a leitura');
}

// áudio transcrito entra como fala da pessoa, marcado como transcrito, e não conta como pendente
{
  const t = { created_at: 11, type: 'incoming', author: { type: 'external' }, text: 'quero saber o valor', message_type: 'voice', transcrito: true };
  const r = recebidoDe([m(10, 'incoming', 'oi'), t]);
  assert.ok(r.texto.includes('[áudio transcrito] quero saber o valor'));
  assert.strictEqual(r.audio, 0);
}

// (28/12, correções) 2: o texto guardado no cache não leva telefone nem número longo
const { textoParaCache, LIMITE_TEXTO, LIMITE_CACHE } = new Function(`${bloco}; return { textoParaCache, LIMITE_TEXTO, LIMITE_CACHE };`)();
const guardado = textoParaCache('me liga no 71 99999-1234 ou 123.456.789-09, quero 2 sessões');
assert.ok(!/\d{4}/.test(guardado), 'telefone e CPF não podem ir ao cache: ' + guardado);
assert.ok(guardado.includes('2 sessões'));
assert.strictEqual(textoParaCache('x'.repeat(LIMITE_CACHE + 500)).length, LIMITE_CACHE);
console.log('ok: cache sem telefone nem CPF');

// (28/12, correções) 3: texto longo cabe até LIMITE_TEXTO; se passar, o corte é avisado
r = recebidoDe([m(10, 'incoming', 'x'.repeat(700), 'external'), m(20, 'incoming', 'y'.repeat(700), 'external'), m(30, 'incoming', 'z'.repeat(700), 'external'), m(40, 'incoming', 'w'.repeat(700), 'external'), m(50, 'incoming', 'v'.repeat(700), 'external')]);
assert.strictEqual(r.cortado, true, 'texto acima de LIMITE_TEXTO deve sinalizar corte');
assert.ok(r.texto.length <= LIMITE_TEXTO);
assert.ok(r.texto.endsWith('v'.repeat(700)), 'o fim da conversa é o que fica');
r = recebidoDe([m(10, 'incoming', 'a'.repeat(1400), 'external', 'text'), m(20, 'incoming', 'b'.repeat(1400), 'external')]);
assert.strictEqual(r.cortado, false, 'dois trechos de 1400 cabem em 3000');
assert.strictEqual(r.texto.length, 2801);
console.log('ok: texto longo cabe e corte é avisado');

// (28/12, correções) 4: o ponto da próxima passada só avança até onde foi lido
const { pontoDoAquecer } = new Function(`${src.slice(src.indexOf('// BEGIN aquecer-ponto'), src.indexOf('// END aquecer-ponto'))}; return { pontoDoAquecer };`)();
assert.strictEqual(pontoDoAquecer({}, [], null, 1000, false), 1000, 'tudo lido: avança até agora');
assert.strictEqual(pontoDoAquecer({}, [], null, 1000, true), 0, 'falha na busca de eventos não avança');
assert.strictEqual(pontoDoAquecer({ 7: 400 }, [7], null, 1000, false), 400, 'conversa não lida mantém o ponto no primeiro evento dela');
assert.strictEqual(pontoDoAquecer({ 7: 400, 8: 900 }, [8], 700, 1000, false), 700, 'trecho de eventos não lido por inteiro limita o ponto');
assert.strictEqual(pontoDoAquecer({ 7: 400 }, [], 700, 1000, false), 700);
console.log('ok: ponto do aquecer não avança além do lido');

// (28/12, revisão do PR 141) limite do cache igual no SQL e no código
const sqlCache = fs.readFileSync(path.join(__dirname, '..', 'supabase/migracoes-pendentes/cache-conversas-texto.sql'), 'utf8');
const limiteSql = Number((sqlCache.match(/length\(texto\)\s*<=\s*(\d+)/) || [])[1]);
assert.strictEqual(limiteSql, LIMITE_CACHE, `limite do SQL (${limiteSql}) diferente do código (${LIMITE_CACHE})`);
console.log('ok: limite do cache igual no SQL e no código');

// (28/12, revisão) conversa que nunca pode ser lida não prende o ponto: sai da fila depois de 36 h
assert.strictEqual(pontoDoAquecer({ 9: 1000 }, [9], null, 1000 + 40 * 3600, false), 1000 + 40 * 3600 - 36 * 3600, 'janela máxima de 36 h');
assert.strictEqual(pontoDoAquecer({ 9: 1000 }, [9], null, 1000 + 40 * 3600, true), 0, 'lista fora de ordem não avança');
console.log('ok: conversa travada sai da fila por idade');

// (28/12, revisão) histórico: áudio transcrito cabe em 600 caracteres; total até 4000
const longaTx = 'c'.repeat(900);
r = recebidoDe([m(10, 'incoming', 'oi', 'external'), { created_at: 11, type: 'incoming', author: { type: 'external' }, text: longaTx, message_type: 'voice', transcrito: true }, m(20, 'outgoing', 'Olá', 'internal'), m(30, 'incoming', 'agora', 'external')]);
const linhaTx = r.historico.split('\n').find(l => l.startsWith('Paciente: [áudio transcrito]'));
assert.ok(linhaTx && linhaTx.length <= 'Paciente: [áudio transcrito] '.length + 600, 'áudio transcrito no histórico passa de 600');
console.log('ok: histórico com áudio transcrito');

// (28/12, revisão) a vírgula do check fica antes do comentário: sem isso o CREATE TABLE não aplica
assert.ok(/check \(length\(texto\) <= 4000\),/.test(sqlCache), 'vírgula do check do cache fora do lugar');
console.log('ok: sintaxe do check do cache');

// (28/12, falas na espera) o que a pessoa disse e ainda não teve resposta da equipe (regra da SQL e de pendentesDeMensagens)
const blocoFalas = src.slice(src.indexOf('// BEGIN falas-espera'), src.indexOf('// END falas-espera'));
const { falasPendentes, pendentesDeMensagens } = new Function(`${bloco}\n${blocoFalas}; return { falasPendentes, pendentesDeMensagens };`)();
const p_ = (quando, texto, tipo = "text", transcrito = false) => ({ quando, texto, tipo, transcrito });
let f = falasPendentes([p_(1020, 'e os horários?'), p_(1030, '', 'voice')], 1030, null);
assert.deepStrictEqual(f.falas.map(x => x.texto), ['e os horários?', ''], 'mídia entra como item');
assert.strictEqual(f.audiosSemTexto, 1, 'áudio sem texto é contado à parte');
assert.strictEqual(f.atrasado, false);
// foto como última mensagem: não deixa o cache parecer atrasado
f = falasPendentes([p_(1020, 'oi'), p_(1030, '', 'picture')], 1030, 1030);
assert.strictEqual(f.atrasado, false, 'foto como última mensagem não atrasa');
assert.strictEqual(f.falas[1].tipo, 'picture');
// cache atrás da última entrada: não mostra fala antiga
f = falasPendentes([p_(1000, 'oi')], 1000, 1500);
assert.deepStrictEqual(f.falas, [], 'cache atrasado não mostra falas');
assert.strictEqual(f.atrasado, true);
// muitas falas longas: até 1200 caracteres, o mais novo fica, e o sinal diz quantas ficaram de fora
f = falasPendentes([p_(1001, '1'.repeat(500)), p_(1002, '2'.repeat(500)), p_(1003, '3'.repeat(500))], 1003, null);
assert.strictEqual(f.falas.length, 2, 'duas de 500 cabem em 1200');
assert.ok(f.falas[1].texto.startsWith('3'), 'o mais novo fica');
assert.strictEqual(f.deFora, 1, 'uma ficou de fora');
// sem corte de três falas: todas as curtas aparecem
f = falasPendentes([1, 2, 3, 4].map(i => p_(1000 + i, 'fala ' + i)), 1004, null);
assert.strictEqual(f.falas.length, 4);
assert.strictEqual(f.deFora, 0);
// leitura ao vivo: resposta da equipe tira o que veio antes; robô não conta
let v = pendentesDeMensagens([
  { id: 'a', created_at: 1000, type: 'incoming', author: { type: 'external' }, text: 'quero saber o valor', message_type: 'text' },
  { id: 'b', created_at: 1010, type: 'outgoing', author: { type: 'internal' }, text: 'Olá', message_type: 'text' },
  { id: 'c', created_at: 1020, type: 'incoming', author: { type: 'external' }, text: 'e os horários?', message_type: 'text' },
  { id: 'd', created_at: 1025, type: 'outgoing', author: { type: 'bot' }, text: 'lembrete', message_type: 'text' },
]);
assert.deepStrictEqual(v.pendentes.map(x => x.texto), ['e os horários?'], 'resposta interna encerra a espera; robô não');
assert.strictEqual(v.ultima, 1025);
console.log('ok: falas pendentes da espera');

// (28/12, revisão 2) uma fala longa chega inteira; o limite só decide quantas entram
const grande = 'x'.repeat(2000) + ' fim';
let g = falasPendentes([p_(1001, grande)], 1001, null);
assert.strictEqual(g.falas[0].texto, grande, 'fala única não é cortada');
assert.strictEqual(g.deFora, 0);
console.log('ok: fala longa inteira');

// escuta de áudio (28/12): conta só o que foi transcrito e entrou no texto ou no histórico da IA
r = recebidoDe([mt(10, 'incoming', '', 'external', 'voice', true), mt(20, 'outgoing', 'ok', 'internal'), mt(30, 'incoming', '', 'external', 'voice', true), mt(40, 'incoming', 'txt')]);
assert.deepStrictEqual(r.ouvidos, { paciente: 2, equipe: 0 });
assert.strictEqual(r.escritos, 1);
r = recebidoDe([mt(5, 'incoming', '', 'external', 'voice', true), mt(6, 'outgoing', '', 'internal', 'voice', true), mt(10, 'outgoing', 'resp', 'internal'), mt(20, 'incoming', 'oi')]);
assert.deepStrictEqual(r.ouvidos, { paciente: 1, equipe: 1 });
assert.deepStrictEqual(recebidoDe([mt(20, 'incoming', 'oi')]).ouvidos, { paciente: 0, equipe: 0 });
assert.strictEqual(recebidoDe([mt(20, 'incoming', '', 'external', 'voice', false)]).ouvidos.paciente, 0);
console.log('leitura: ok');
