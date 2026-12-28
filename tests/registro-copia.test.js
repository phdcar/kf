// "Aprender com o que foi enviado" (28/12): regras puras do registro de cópias, extraídas do código real.
// Confere o nome que sai do texto, o rótulo fechado da situação e a limpeza do servidor. Rodar: node --test tests/registro-copia.test.js
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const raiz = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(raiz, 'app.js'), 'utf8');
const ini = app.indexOf('const SITUACOES_COPIA'), fim = app.indexOf('// Aprender com o que foi enviado (28/12)', ini);
assert.ok(ini > 0 && fim > ini, 'bloco do registro não encontrado em app.js');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(app.slice(ini, fim) + '\n;this.situacaoCopia=situacaoCopia;this.limpaNomes=limpaNomes;', ctx);
const { situacaoCopia, limpaNomes } = ctx;

const srvSrc = fs.readFileSync(path.join(raiz, 'supabase/functions/kf-tarefas/index.ts'), 'utf8');
const linha = srvSrc.split('\n').find(l => l.startsWith('const limpaTextoCopia = '));
assert.ok(linha, 'limpaTextoCopia não encontrado no servidor');
const limpaTextoCopia = vm.runInNewContext(linha.replace('(t: string)', '(t)').replace(/;\s*$/, '') + ';limpaTextoCopia', {});

test('o nome sai em qualquer grafia: maiúsculas, minúsculas, acento e espaço duplo', () => {
  assert.strictEqual(limpaNomes('Oi, ANA  lima! Ana Lima de novo.', 'Ana Lima'), 'Oi, [nome]! [nome] de novo.');
  assert.strictEqual(limpaNomes('oi joao  MARIO, tudo bem?', 'João Mário'), 'oi [nome], tudo bem?');
  assert.strictEqual(limpaNomes('Oi Ana, tudo bem?', 'Ana Lima'), 'Oi [nome], tudo bem?');
});
test('o primeiro nome só sai como palavra inteira', () => {
  assert.strictEqual(limpaNomes('Ananias pediu horário com Ana.', 'Ana Lima'), 'Ananias pediu horário com [nome].');
  assert.strictEqual(limpaNomes('Anaí também.', 'Ana Lima'), 'Anaí também.');
});
test('partes com menos de três letras e nome vazio não mexem no texto', () => {
  assert.strictEqual(limpaNomes('Oi de Al, tudo bem?', 'Al de'), 'Oi de Al, tudo bem?');
  assert.strictEqual(limpaNomes('Oi, Ana.', ''), 'Oi, Ana.');
});
test('situação sai sempre de rótulo fechado', () => {
  assert.strictEqual(situacaoCopia('gancho', { situacao: { janela: { aberta: true } } }), 'espera_janela_aberta');
  assert.strictEqual(situacaoCopia('gancho', { situacao: { janela: { aberta: false } } }), 'espera_janela_fechada');
  assert.strictEqual(situacaoCopia('gancho', { situacao: {} }), 'espera');
  assert.strictEqual(situacaoCopia('gancho', null), 'ficha');
  assert.strictEqual(situacaoCopia('proxima', null), 'proxima');
  assert.strictEqual(situacaoCopia('copia', null), 'ficha');
});
test('servidor tira telefone, CPF, cartão e e-mail do texto', () => {
  assert.strictEqual(limpaTextoCopia('Liga 11 98765-4321 ou x@y.com'), 'Liga [número] ou [contato]');
  assert.strictEqual(limpaTextoCopia('CPF 123.456.789-09 ok'), 'CPF [número] ok');
  assert.strictEqual(limpaTextoCopia('Sessão em 15:30 de sábado, 2 vezes'), 'Sessão em 15:30 de sábado, 2 vezes');
});
