// Passagem da fila às 17h30 (Carlos, 29/12): a Renata até 17h30, a Isis depois, e quem escreveu fora do horário da Renata vai para o topo de manhã.
// Só testa as funções puras do bloco passagem-fila de app.js. Dados inventados. Uso: node tests/passagem-fila.test.js
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const bloco = src.slice(src.indexOf('// BEGIN passagem-fila'), src.indexOf('// END passagem-fila'));
const { filaDe, foraDoExpediente, foraDaEspera, minutoBahia } = new Function(`const TZ = 'America/Bahia'; ${bloco}; return { filaDe, foraDoExpediente, foraDaEspera, minutoBahia };`)();
// horário de Salvador: UTC-3, sem horário de verão. 2026-12-29 é uma terça-feira.
const bahia = (d, h, m = 0) => Date.UTC(2026, 11, d, h + 3, m);  // Date.UTC aceita 24h+ e vira o dia certo

// marcos do dia
assert.strictEqual(filaDe(bahia(29, 8, 59)), 'isis', 'antes das 9h, a fila é da Isis (a noite toda)');
assert.strictEqual(filaDe(bahia(29, 9, 0)), 'renata', 'às 9h em ponto começa a Renata');
assert.strictEqual(filaDe(bahia(29, 17, 29)), 'renata', '17h29 ainda é da Renata');
assert.strictEqual(filaDe(bahia(29, 17, 30)), 'isis', '17h30 em ponto passa para a Isis');
assert.strictEqual(filaDe(bahia(29, 23, 59)), 'isis', 'noite, à Isis');
// virada do dia: 00h00 ainda é a Isis; a Renata volta às 9h do dia seguinte
assert.strictEqual(filaDe(bahia(29, 0, 0)), 'isis', 'meia-noite: Isis');
assert.strictEqual(filaDe(bahia(30, 0, 0)), 'isis', 'virada para a manhã seguinte, antes das 9h: Isis');
assert.strictEqual(filaDe(bahia(30, 9, 0)), 'renata', 'manhã seguinte às 9h: Renata');
// hora de meia-noite nunca vira "24" (alguns navegadores formatam assim)
assert.strictEqual(minutoBahia(bahia(29, 0, 0)), 0);

// escrita fora do horário da Renata
assert.strictEqual(foraDoExpediente(bahia(28, 20, 0)), true, 'mensagem de 20h de ontem é fora');
assert.strictEqual(foraDoExpediente(bahia(29, 10, 0)), false, 'mensagem de 10h é dentro');
assert.strictEqual(foraDoExpediente(bahia(29, 17, 30)), true, 'mensagem exatamente às 17h30 já é fora');
assert.strictEqual(foraDaEspera({ desde: new Date(bahia(28, 20)).toISOString() }), true);
assert.strictEqual(foraDaEspera({ desde: new Date(bahia(29, 10)).toISOString() }), false);
// sem data válida, não vai para o topo
assert.strictEqual(foraDaEspera({ desde: 'não é data' }), false);
assert.strictEqual(foraDaEspera({}), false);
console.log('passagem-fila: todos os testes passaram');
