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
const js = src.slice(ini, fim).replace('(cs: any[], nome: string): any', '(cs, nome)').replace('(x: string)', '(x)').replace('(nome: string, pedir: (path: string) => Promise<any>): Promise<any>', '(nome, pedir)');
const { contatoUnicoKommo, contatoPorNomeKommo } = vm.runInNewContext(js + ';({ contatoUnicoKommo, contatoPorNomeKommo })', { encodeURIComponent });
const acao = src.slice(src.indexOf("if (q.acao === 'kommo') {"), src.indexOf("if (q.acao === 'mapa_valores')"));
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

// o Kommo devolve só até o limite pedido: o serviço de mentira corta a lista como o de verdade
const servico = todos => async p => ({ _embedded: { contacts: todos.slice(0, Number(new URL('https://x' + p).searchParams.get('limit'))) } });
test('a ação kommo usa a busca com página inteira', () => {
  assert.ok(acao.includes('contatoPorNomeKommo(nome, kommo)'), 'a ação kommo não chama contatoPorNomeKommo');
  assert.ok(!/limit=10\b/.test(acao), 'a ação kommo ainda pede só 10 contatos');
});
test('a segunda pessoa de mesmo nome depois da 10ª posição ainda conta', async () => {
  const todos = [c(1, 'Bia Souza'), ...Array.from({ length: 9 }, (_, i) => c(10 + i, 'Bia Souza ' + 'ABCDEFGHI'[i])), c(99, 'Bia Souza')];
  assert.strictEqual(todos.findIndex(x => x.id === 99), 10);
  assert.strictEqual(await contatoPorNomeKommo('Bia Souza', servico(todos)), 'varios');
});
test('página cheia: ninguém é escolhido, mesmo com um só nome igual à vista', async () => {
  const todos = [c(1, 'Bia Souza'), ...Array.from({ length: 300 }, (_, i) => c(10 + i, 'Bia Souza ' + i))];
  assert.strictEqual(await contatoPorNomeKommo('Bia Souza', servico(todos)), 'varios');
});
test('busca pequena com um só nome igual: escolhe essa pessoa', async () => {
  assert.strictEqual((await contatoPorNomeKommo('Bia Souza', servico([c(1, 'Bia Souza'), c(2, 'Bia Souza Lima')]))).id, 1);
});
