// Origem do lead no Kommo (22/12). Dados fictícios. Rodar: node --test tests/origem.test.js
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'supabase/functions/kf-tarefas/index.ts'), 'utf8');
const ini = src.indexOf('// BEGIN origem-kommo'), fim = src.indexOf('// END origem-kommo');
assert.ok(ini > 0 && fim > ini, 'bloco origem-kommo não encontrado');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(src.slice(ini, fim) + '\n;this.origemDeLead=origemDeLead;this.origemDoKommo=origemDoKommo;', ctx);
const { origemDeLead, origemDoKommo } = ctx;
const lead = (origem, campanha) => ({ custom_fields_values: [
  ...(origem === undefined ? [] : [{ field_id: 1251380, values: [{ value: origem }] }]),
  ...(campanha === undefined ? [] : [{ field_id: 1251440, values: [{ value: campanha }] }]),
] });

test('Origem Trafego e Instagram (bio) continuam iguais', () => {
  assert.strictEqual(origemDeLead(lead('Trafego')), 'trafego');
  assert.strictEqual(origemDeLead(lead('Instagram')), 'bio');
});

test('Origem Recorrencia vale como da casa (só ícone)', () => {
  assert.strictEqual(origemDeLead(lead('Recorrencia', 'Trafego')), 'casa');
  assert.strictEqual(origemDoKommo('Recorrencia'), 'casa');
});

test('Origem vazia com Campanha Trafego vale como tráfego pago', () => {
  assert.strictEqual(origemDeLead(lead('', 'Trafego')), 'trafego');
  assert.strictEqual(origemDeLead(lead(undefined, 'Trafego')), 'trafego');
});

test('Origem vazia sem campanha de tráfego não recebe ícone', () => {
  assert.strictEqual(origemDeLead(lead('', 'Resgate')), null);
  assert.strictEqual(origemDeLead(lead()), null);
  assert.strictEqual(origemDeLead(null), null);
});

test('Origem preenchida outra (ex.: Google) não cai na campanha', () => {
  assert.strictEqual(origemDeLead(lead('Google', 'Trafego')), null);
});
