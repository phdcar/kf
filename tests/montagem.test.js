// Controle da montagem da base do Faccia (22/12). Dados fictícios. Rodar: node --test tests/montagem.test.js
// Lê o bloco "controle-montagem" de index.ts (trecho em JavaScript puro) e roda aqui.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'supabase/functions/kf-tarefas/index.ts'), 'utf8');
const ini = src.indexOf('// BEGIN controle-montagem'), fim = src.indexOf('// END controle-montagem');
assert.ok(ini > 0 && fim > ini, 'bloco controle-montagem não encontrado');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(src.slice(ini, fim) + '\n;this.podeMontar=podeMontar;this.bloqueioAposErro=bloqueioAposErro;this.parcialValido=parcialValido;this.MIN=MONTAGEM_PAUSA_MIN_MS;this.TRAV=MONTAGEM_TRAVADA_MS;', ctx);
const { podeMontar, bloqueioAposErro, parcialValido, MIN, TRAV } = ctx;
const MIN_MS = 60e3;

test('sem estado no banco, pode montar', () => {
  assert.strictEqual(podeMontar(null, 1000), true);
});

test('429 com Retry-After curto ainda espera 15 min, não tenta de novo na abertura seguinte', () => {
  const agora = 1e12;
  const bloqueadoAte = bloqueioAposErro({ retryAfter: '30' }, agora);
  assert.strictEqual(bloqueadoAte, agora + MIN);
  assert.strictEqual(podeMontar({ bloqueadoAte }, agora + 2 * MIN_MS), false);
  assert.strictEqual(podeMontar({ bloqueadoAte }, agora + MIN + 1), true);
});

test('Retry-After longo é respeitado (limite diário)', () => {
  const agora = 1e12;
  assert.strictEqual(bloqueioAposErro({ retryAfter: '7200' }, agora), agora + 7200e3);
});

test('erro sem Retry-After espera o mínimo', () => {
  const agora = 1e12;
  assert.strictEqual(bloqueioAposErro({}, agora), agora + MIN);
  assert.strictEqual(bloqueioAposErro({ retryAfter: 'abc' }, agora), agora + MIN);
});

test('montagem em curso bloqueia outra montagem (uma por vez)', () => {
  const agora = 1e12;
  assert.strictEqual(podeMontar({ emCursoDesde: agora - MIN_MS }, agora), false);
});

test('montagem travada (mais de 10 min) pode ser retomada', () => {
  const agora = 1e12;
  assert.strictEqual(podeMontar({ emCursoDesde: agora - TRAV - 1 }, agora), true);
});

test('base já montada (estado ok) permite a montagem do dia seguinte', () => {
  const agora = 1e12;
  assert.strictEqual(podeMontar({ ok: agora - 86400e3 }, agora), true);
});

test('progresso parcial recente é retomado; velho de mais é descartado', () => {
  const agora = 1e12;
  const recente = { ini: '2026-03-01', cur: 'abc', apps: [1, 2], em: agora - 60e3 };
  assert.strictEqual(parcialValido({ parcial: recente }, agora), recente);
  const velho = { ...recente, em: agora - 7 * 3600e3 };
  assert.strictEqual(parcialValido({ parcial: velho }, agora), null);
  assert.strictEqual(parcialValido(null, agora), null);
});
