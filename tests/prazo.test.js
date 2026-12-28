// Relógio da primeira resposta (28/12): conta só minutos de atendimento (dia útil, 9h às 19h, Bahia).
// Dados inventados. Uso: node tests/prazo.test.js
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const bloco = src.slice(src.indexOf('// BEGIN prazo-resposta'), src.indexOf('// END prazo-resposta'));
const { minutosUteis, fimDoPrazo, PRAZO_MIN } = new Function(`${bloco}; return { minutosUteis, fimDoPrazo, PRAZO_MIN };`)();
// horário de Salvador: UTC-3. 2026-12-28 é uma segunda-feira.
const bahia = (d, h, m = 0) => Date.parse(`2026-12-${String(d).padStart(2, '0')}T${String(h + 3).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);
const iso = ms => new Date(ms - 3 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');

assert.strictEqual(PRAZO_MIN, 15);
// dentro do horário: conta o tempo real
assert.strictEqual(minutosUteis(bahia(28, 10), bahia(28, 10, 15)), 15);
// sexta 18h50 até sábado 10h: só 10 minutos de atendimento (18h50 às 19h)
assert.strictEqual(minutosUteis(bahia(25, 18, 50), bahia(26, 10)), 10);
// sexta 20h até segunda 9h10: fim de semana e noite não contam; segunda 9h às 9h10 = 10 min
assert.strictEqual(minutosUteis(bahia(25, 20), bahia(28, 9, 10)), 10);
// antes das 9h: não conta até 9h
assert.strictEqual(minutosUteis(bahia(28, 7), bahia(28, 9, 5)), 5);
// desde no futuro ou igual: zero
assert.strictEqual(minutosUteis(bahia(28, 10), bahia(28, 10)), 0);
// atravessa dias úteis: segunda 18h45 até terça 9h30 = 15 + 30 = 45
assert.strictEqual(minutosUteis(bahia(28, 18, 45), bahia(29, 9, 30)), 15 + 30);

// o instante em que os minutos se completam, pulando a noite e o fim de semana
assert.strictEqual(iso(fimDoPrazo(bahia(28, 10), 15)), '2026-12-28 10:15');
assert.strictEqual(iso(fimDoPrazo(bahia(28, 18, 55), 15)), '2026-12-29 09:10');   // 5 min na segunda + 10 na terça
assert.strictEqual(iso(fimDoPrazo(bahia(25, 18, 50), 15)), '2026-12-28 09:05');   // sexta: 10 min, depois segunda 9h05
assert.strictEqual(iso(fimDoPrazo(bahia(26, 12), 15)), '2026-12-28 09:15');      // sábado: começa na segunda às 9h
// ida e volta: o que fimDoPrazo devolve tem exatamente o prazo de atendimento
const ida = fimDoPrazo(bahia(25, 18, 50), 40);
assert.strictEqual(minutosUteis(bahia(25, 18, 50), ida), 40);
console.log('prazo: ok');
