// Cruzamento das cópias (28/12): regras puras, extraídas do código real. Dados fictícios.
// Rodar: node --test tests/cruzamento-copias.test.js
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const raiz = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(raiz, 'supabase/functions/kf-tarefas/index.ts'), 'utf8');
const ini = src.indexOf('// BEGIN cruzamento-copias (28/12)'), fim = src.indexOf('// END cruzamento-copias');
assert.ok(ini > 0 && fim > ini, 'bloco cruzamento-copias não encontrado');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(src.slice(ini, fim) + '\n;this.resultadoCopia=resultadoCopia;this.pesoPermitido=pesoPermitido;this.resumoGrupos=resumoGrupos;this.MIN_GRUPO=MIN_GRUPO;', ctx);
const { resultadoCopia, pesoPermitido, resumoGrupos, MIN_GRUPO } = ctx;

const copiada = 'Oi, tudo bem? Posso te mostrar um horário para a sua avaliação com a Dra. Kamila nesta semana?';

test('sem mensagem enviada no período: não enviada', () => {
  assert.strictEqual(resultadoCopia(copiada, []), 'nao_enviada');
});
test('mensagem igual, ou só com o nome trocado: usada', () => {
  assert.strictEqual(resultadoCopia(copiada, [copiada]), 'usada');
  assert.strictEqual(resultadoCopia(copiada, [copiada.replace('Oi,', 'Oi Ana,')]), 'usada');
});
test('mensagem mexida pela equipe: editada', () => {
  assert.strictEqual(resultadoCopia(copiada, ['Oi! Posso te mostrar um horário para a avaliação com a Dra. Kamila esta semana, tudo bem?']), 'editada');
});
test('mensagem diferente da copiada: não usada', () => {
  assert.strictEqual(resultadoCopia(copiada, ['Bom dia, a clínica abre às 8h.']), 'nao_usada');
});
test('valor de tratamento, média, desconto, parcela, vídeo e oferta tiram o peso', () => {
  for (const t of [
    'Em média o tratamento custa R$ 8.000.',
    'Temos desconto para quem fecha hoje.',
    'Dá para parcelar em 10x.',
    'Posso te mandar um vídeo da Dra.',
    'Oferta especial só esta semana.',
    'O tratamento completo sai por R$ 10.000.',
    'Promoção de inverno.',
  ]) assert.strictEqual(pesoPermitido(t), false, t);
});
test('valor da consulta, R$ 300, e conversa sem valor podem ganhar peso', () => {
  assert.strictEqual(pesoPermitido('A consulta tem planejamento da Dra. Kamila e custa R$ 300.'), true);
  assert.strictEqual(pesoPermitido(copiada), true);
});
test('grupo pequeno não mostra taxa nem ganha peso', () => {
  const g = resumoGrupos([{ tela: 'gancho', ideia: 'ia', situacao: 'espera', origem: 'trafego', abordagem: 'x', permitido: true, n: 12, cruzadas: 10, respondeu: 6, agendou: 0, pagou: 0 }])[0];
  assert.strictEqual(MIN_GRUPO, 30);
  assert.strictEqual(g.visivel, false);
  assert.strictEqual(g.resposta, null);
  assert.strictEqual(g.peso, 'sem peso ainda');
  assert.notStrictEqual(g.peso, 'pode ganhar peso');
});
test('grupo com 30 cruzadas mostra taxa e pode ganhar peso se a regra de texto passar', () => {
  const g = resumoGrupos([{ tela: 'gancho', ideia: 'ia', situacao: 'espera', origem: 'bio', abordagem: 'x', permitido: true, n: 40, cruzadas: 30, respondeu: 15, agendou: 6, pagou: 0 }])[0];
  assert.strictEqual(g.visivel, true);
  assert.strictEqual(g.resposta, 50);
  assert.strictEqual(g.agendamento, 20);
  assert.strictEqual(g.peso, 'pode ganhar peso');
});
test('texto que viola a regra nunca ganha peso, mesmo com grupo grande e bom resultado', () => {
  const g = resumoGrupos([{ tela: 'gancho', ideia: 'ia', situacao: 'espera', origem: 'bio', abordagem: 'x', permitido: false, n: 40, cruzadas: 40, respondeu: 40, agendou: 40, pagou: 40 }])[0];
  assert.strictEqual(g.peso, 'fora da regra de texto');
});
