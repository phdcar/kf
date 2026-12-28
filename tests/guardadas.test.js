// Respostas da IA guardadas no aparelho valem só para o mesmo dia e a mesma versão do aplicativo (28/12).
const assert = require('assert');
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../app.js', 'utf8');
const pega = nome => { const m = src.match(new RegExp('^function ' + nome + '\\(.*$', 'm')); assert.ok(m, 'não achei ' + nome); return m[0]; };
const mem = {};
const localStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
const mk = VERSAO => new Function('localStorage', 'D', 'VERSAO', 'GK', 'OBJK',
  [pega('ganchosGuardados'), pega('guardarGanchos'), pega('objecaoGuardada'), pega('guardarObjecao')].join('\n') +
  '\nreturn { ganchosGuardados, guardarGanchos, objecaoGuardada, guardarObjecao };')(localStorage, { data: '2026-12-27' }, VERSAO, 'g', 'o');
const a = mk(138), b = mk(139);
a.guardarGanchos('x', { ok: 1 }); a.guardarObjecao('y', { ok: 2 });
assert.deepStrictEqual(a.ganchosGuardados().x, { ok: 1 }, 'mesma versão: mantém');
assert.deepStrictEqual(a.objecaoGuardada('y'), { ok: 2 }, 'mesma versão: mantém a objeção');
assert.deepStrictEqual(b.ganchosGuardados(), {}, 'versão nova: descarta');
assert.strictEqual(b.objecaoGuardada('y'), null, 'versão nova: descarta a objeção');
mem.g = JSON.stringify({ data: '2026-12-27', itens: { x: { velho: 1 } } });
mem.o = JSON.stringify({ data: '2026-12-27', itens: { y: { velho: 1 } } });
assert.deepStrictEqual(b.ganchosGuardados(), {}, 'sem versão gravada: descarta');
assert.strictEqual(b.objecaoGuardada('y'), null, 'sem versão gravada: descarta a objeção');
b.guardarGanchos('z', { novo: 1 });
assert.deepStrictEqual(Object.keys(b.ganchosGuardados()), ['z'], 'grava de novo sem carregar as antigas');
console.log('guardadas: ok');
