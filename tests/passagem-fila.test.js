// Passagem da fila às 17h30 (Carlos, 29/12): a Renata até 17h30, a Isis depois; fim de semana e feriado; ordem da espera.
// Só testa as funções puras do bloco passagem-fila de app.js. Dados inventados. Uso: node tests/passagem-fila.test.js
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const bloco = src.slice(src.indexOf('// BEGIN passagem-fila'), src.indexOf('// END passagem-fila'));
const carrega = (troca = []) => { let b = bloco; for (const [a, c] of troca) { assert.ok(b.includes(a), `trecho não achado: ${a}`); b = b.replace(a, c); } return new Function(`const TZ = 'America/Bahia'; ${b}; return { filaDe, foraDoExpediente, foraDaEspera, minutoBahia, textoFila, ordenaFila };`)(); };
const F = carrega();
// horário de Salvador: UTC-3, sem horário de verão. 2026-12-25 é sexta; 2026-12-26 sábado; 2026-12-27 domingo; 2026-12-28 segunda; 2026-12-29 terça.
const bahia = (d, h, m = 0) => Date.UTC(2026, 11, d, h + 3, m);  // Date.UTC aceita 24h+ e vira o dia certo

// marcos do dia (terça)
assert.strictEqual(F.filaDe(bahia(29, 8, 59)), 'isis', 'antes das 9h, a Isis');
assert.strictEqual(F.filaDe(bahia(29, 9, 0)), 'renata', 'às 9h começa a Renata');
assert.strictEqual(F.filaDe(bahia(29, 17, 29)), 'renata', '17h29 ainda é da Renata');
assert.strictEqual(F.filaDe(bahia(29, 17, 30)), 'isis', '17h30 em ponto passa para a Isis');
assert.strictEqual(F.filaDe(bahia(29, 23, 59)), 'isis', 'noite, Isis');
// virada: 00h00 ainda é a Isis; a Renata volta às 9h do dia seguinte (terça 30 é quarta)
assert.strictEqual(F.filaDe(bahia(30, 0, 0)), 'isis', 'virada para a manhã seguinte, antes das 9h: Isis');
assert.strictEqual(F.filaDe(bahia(30, 9, 0)), 'renata', 'quarta às 9h: Renata');
// meia-noite nunca vira "24"
assert.strictEqual(F.minutoBahia(bahia(29, 0, 0)), 0);

// sexta à noite vista na segunda: fora do horário, e a Renata vê no topo se a janela estiver aberta
assert.strictEqual(F.foraDoExpediente(bahia(25, 20)), true, 'sexta 20h é fora');
assert.strictEqual(F.foraDoExpediente(bahia(28, 10)), false, 'segunda 10h é dentro');
assert.strictEqual(F.foraDoExpediente(bahia(29, 17, 30)), true, '17h30 já é fora');
assert.strictEqual(F.foraDaEspera({ desde: new Date(bahia(25, 20)).toISOString() }), true);
assert.strictEqual(F.foraDaEspera({ desde: 'não é data' }), false);
assert.strictEqual(F.foraDaEspera({}), false);

// fim de semana e feriado, conforme a configuração (padrão: mesma regra; alterar aqui quando o Carlos decidir)
assert.strictEqual(F.filaDe(bahia(26, 10)), 'isis', 'sábado 10h: Isis (decisão do Carlos, 29/12)');
const FDS = carrega([["const FILA_FIM_DE_SEMANA = 'isis';", "const FILA_FIM_DE_SEMANA = 'renata';"]]);
assert.strictEqual(FDS.filaDe(bahia(26, 10)), 'renata', 'se a configuração voltar à regra dos dias úteis, sábado é da Renata');
assert.strictEqual(FDS.filaDe(bahia(28, 10)), 'renata', 'segunda continua da Renata');
const FER = carrega([["const FILA_FERIADOS = [];", "const FILA_FERIADOS = ['2026-12-25'];"]]);
assert.strictEqual(FER.filaDe(bahia(25, 10)), 'isis', 'feriado: Isis o dia todo');
assert.strictEqual(FER.filaDe(bahia(28, 10)), 'renata', 'dia seguinte ao feriado, normal');

// texto do aviso
assert.strictEqual(F.textoFila(bahia(29, 10)), 'Agora com a Renata; às 17h30 passa para a Isis.');
assert.strictEqual(F.textoFila(bahia(29, 17, 30)), 'Agora com a Isis; a Renata retoma amanhã às 9h.');
assert.strictEqual(F.textoFila(bahia(29, 23, 0)), 'Agora com a Isis; a Renata retoma amanhã às 9h.', 'noite de terça');
assert.strictEqual(F.textoFila(bahia(26, 10)), 'Agora com a Isis; a Renata retoma na segunda às 9h.', 'sábado: volta na segunda');
assert.strictEqual(F.textoFila(bahia(25, 20)), 'Agora com a Isis; a Renata retoma na segunda às 9h.', 'sexta à noite: pula o fim de semana');
assert.strictEqual(F.textoFila(bahia(28, 7)), 'Agora com a Isis; a Renata retoma às 9h.', 'segunda cedo: ainda hoje');

// ordem da espera. Itens: janela aberta com pouco tempo (U), fora do horário (F), dentro do horário (O), fechada (C).
const it = (nome, janela, desde, ord) => ({ nome, desde: new Date(desde).toISOString(), situacao: janela === 'fechada' ? { janela: { aberta: false }, horas: 30 } : { janela: { aberta: true, restaMin: janela } }, ord });
const base = (a, b) => a.ord - b.ord;  // a ordem de sempre, simulada: ord 1, 2, 3, 4 nessa ordem
const U = it('Urgente', 60, bahia(29, 9, 30), 3), F1 = it('Noite', 600, bahia(28, 20), 1), O = it('Dentro', 300, bahia(29, 9, 45), 2), C = it('Fechada', 'fechada', bahia(28, 19), 4);
const nomes = l => l.map(x => x.nome).join(' > ');
// sábado escrito, visto na segunda de manhã: fora do horário, no topo da fila da Renata
const SAB = it('De sábado', 500, bahia(26, 11), 7);
assert.strictEqual(F.foraDaEspera(SAB), true, 'mensagem de sábado conta como fora do horário');
assert.strictEqual(nomes(F.ordenaFila([U, F1, O, C], 'renata', bahia(29, 10), base)), 'Urgente > Noite > Dentro > Fechada', 'Renata de manhã: urgente, depois fora do horário, depois o resto, fechada por último');
assert.strictEqual(nomes(F.ordenaFila([U, F1, O, C], 'isis', bahia(29, 18), base)), 'Noite > Dentro > Urgente > Fechada', 'Isis à noite: ordem de sempre');
assert.strictEqual(nomes(F.ordenaFila([U, F1, O, C], 'deise', bahia(29, 10), base)), 'Noite > Dentro > Urgente > Fechada', 'Deise: nada muda');
assert.strictEqual(nomes(F.ordenaFila([U, F1, O, C], 'carlos', bahia(29, 10), base)), 'Noite > Dentro > Urgente > Fechada', 'Carlos: nada muda');
// fora do horário nunca passa de quem tem menos de 2 h, mesmo na janela de Renata
const F2 = it('Sexta', 500, bahia(25, 20), 9), U2 = it('Quase fechando', 45, bahia(29, 9, 50), 8);
assert.strictEqual(nomes(F.ordenaFila([F2, U2], 'renata', bahia(29, 10), base)), 'Quase fechando > Sexta');
// dentro da janela aberta, quem escreveu fora do horário vai antes de quem tem o mesmo tipo de janela
const O2 = it('Dentro 2', 400, bahia(29, 9, 40), 5);
assert.strictEqual(nomes(F.ordenaFila([O2, F2], 'renata', bahia(29, 10), base)), 'Sexta > Dentro 2');
// sem janela informada (situacao ausente) não quebra
const SemJ = { nome: 'Sem janela', desde: new Date(bahia(29, 9, 50)).toISOString(), ord: 0 };
assert.strictEqual(nomes(F.ordenaFila([SemJ, U2], 'renata', bahia(29, 10), base)), 'Quase fechando > Sem janela', 'sem janela informada fica depois das janelas abertas');
console.log('passagem-fila: todos os testes passaram');
