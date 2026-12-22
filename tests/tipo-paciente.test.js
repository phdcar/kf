// Dados inventados. Rodar: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const T = require('../tipo-paciente.js');

test('níveis pelo total pago', () => {
  assert.strictEqual(T.nivelDoValor(9999.99), null);
  assert.strictEqual(T.nivelDoValor(10000), 'vip');
  assert.strictEqual(T.nivelDoValor(14999), 'vip');
  assert.strictEqual(T.nivelDoValor(15000), 'queen');
  assert.strictEqual(T.nivelDoValor(null), null);
});

test('origem: só Trafego e Instagram geram ícone', () => {
  assert.strictEqual(T.origemDoKommo('Trafego'), 'trafego');
  assert.strictEqual(T.origemDoKommo('Instagram'), 'bio');
  assert.strictEqual(T.origemDoKommo('Google'), null);
  assert.strictEqual(T.origemDoKommo(''), null);
});

test('casa vale sobre a origem', () => {
  const r = T.tipoPaciente({ casa: true, origem: 'trafego' });
  assert.strictEqual(r.tipo, 'casa');
  assert.strictEqual(r.icone, '🏠');
  assert.strictEqual(r.rotulo, 'Da casa');
});

test('casa provável aparece no rótulo', () => {
  const r = T.tipoPaciente({ casa: true, provavel: true });
  assert.strictEqual(r.rotulo, 'Da casa (provável)');
});

test('bio e tráfego', () => {
  assert.strictEqual(T.tipoPaciente({ origem: 'bio' }).icone, '🌿');
  assert.strictEqual(T.tipoPaciente({ origem: 'trafego' }).icone, '📣');
  assert.strictEqual(T.tipoPaciente({}).icone, '');
});

test('Queen e VIP têm ícone próprio, sem valor', () => {
  const r = T.tipoPaciente({ casa: true, nivel: 'queen' });
  assert.strictEqual(r.icone_nivel, '👑');
  assert.strictEqual(r.rotulo_nivel, 'Queen');
  assert.ok(!JSON.stringify(r).match(/\d{4,}/), 'nenhum valor em dinheiro na saída');
});

test('casamento de nome: só completo, único, sem acento', () => {
  const lista = ['Lívia Santana', 'Carla Fernandes', 'Carla Souza', 'Ana'];
  assert.strictEqual(T.casarPorNome('livia santana', lista), 0);
  assert.strictEqual(T.casarPorNome('Carla Fernandes', lista), 1);
  assert.strictEqual(T.casarPorNome('Carla F.', lista), -1, 'abreviado não casa');
  assert.strictEqual(T.casarPorNome('Ana', lista), -1, 'primeiro nome não casa');
  assert.strictEqual(T.casarPorNome('Ana Paula', lista), -1);
});

test('nome repetido nos dois lados não casa', () => {
  const lista = ['Maria Lima', 'Maria Lima'];
  assert.strictEqual(T.casarPorNome('Maria Lima', lista), -1);
});
