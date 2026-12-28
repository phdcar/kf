// Busca por nome na função (28/12): com mais de um contato de mesmo nome, ninguém é escolhido. Nomes inventados.
// Rodar: node --test tests/mesmo-nome.test.js
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '../supabase/functions/kf-tarefas/index.ts'), 'utf8');
const ini = src.indexOf('// BEGIN contato-unico'), fim = src.indexOf('// END contato-unico');
assert.ok(ini > 0 && fim > ini, 'bloco contato-unico não encontrado');
const js = src.slice(ini, fim).replace('(cs: any[], nome: string): any', '(cs, nome)').replace('(x: string)', '(x)');
const contatoUnicoKommo = vm.runInNewContext(js + ';contatoUnicoKommo', {});
const c = (id, name) => ({ id, name });

test('um só contato com o nome completo igual é escolhido', () => {
  assert.strictEqual(contatoUnicoKommo([c(1, 'Bia Souza'), c(2, 'Bia Souza Lima')], 'bia  souza').id, 1);
});
test('duas pessoas com o mesmo nome: ninguém é escolhido', () => {
  assert.strictEqual(contatoUnicoKommo([c(1, 'Bia Souza'), c(2, 'BIA SOUZA')], 'Bia Souza'), 'varios');
  assert.strictEqual(contatoUnicoKommo([c(1, 'Bia'), c(2, 'Bía')], 'Bia'), 'varios');
});
test('sem nome igual: só vale quando a busca trouxe um único contato', () => {
  assert.strictEqual(contatoUnicoKommo([c(1, 'Bia Souza Lima')], 'Bia').id, 1);
  assert.strictEqual(contatoUnicoKommo([c(1, 'Bia Souza'), c(2, 'Bia Lima')], 'Bia'), 'varios');
  assert.strictEqual(contatoUnicoKommo([], 'Bia'), null);
});
