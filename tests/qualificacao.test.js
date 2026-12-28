// Qualificação para o Faccia (28/12): a conversa vira texto sem telefone e a saída da IA é limpa. Dados fictícios.
// Rodar: node --test tests/qualificacao.test.js
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'supabase/functions/kf-tarefas/index.ts'), 'utf8');
const trecho = (a, b) => {
  const i = src.indexOf(a), f = src.indexOf(b);
  assert.ok(i > 0 && f > i, `bloco ${a} não encontrado`);
  return src.slice(i, f);
};
const ctx = {};
vm.createContext(ctx);
// leitura-recebido traz semNumeros e ROTULO_MIDIA; o bloco qualificacao só usa essas funções e constantes
vm.runInContext(
  trecho('// BEGIN leitura-recebido', '// END leitura-recebido') +
  trecho('// BEGIN qualificacao', '// END qualificacao') +
  '\n;this.conversaDe=conversaDe;this.sanearQualificacao=sanearQualificacao;this.QUAL_CAMPOS=QUAL_CAMPOS;',
  ctx);
const { conversaDe, sanearQualificacao, QUAL_CAMPOS } = ctx;

test('conversa: paciente, equipe e automático, em ordem, sem telefone', () => {
  const r = conversaDe([
    { type: 'outgoing', created_at: 300, text: 'Claro, posso te ajudar.', author: { type: 'internal' } },
    { type: 'incoming', created_at: 100, text: 'Oi, quero saber da consulta. Me chama no 71 99999-1234', message_type: 'text' },
    { type: 'outgoing', created_at: 200, text: 'Lembrete automático.', author: { type: 'bot' } },
    { type: 'incoming', created_at: 400, text: '', message_type: 'voice' },
  ]);
  assert.strictEqual(r.n, 2, 'conta as mensagens da paciente, mesmo as só de mídia');
  assert.strictEqual(r.texto, [
    'Paciente: Oi, quero saber da consulta. Me chama no [número]',
    'Automático: Lembrete automático.',
    'Equipe: Claro, posso te ajudar.',
    'Paciente: [áudio]',
  ].join('\n'));
});

test('conversa: sem mensagens válidas, n = 0', () => {
  const v = conversaDe([]);
  assert.strictEqual(v.texto, '');
  assert.strictEqual(v.n, 0);
  assert.strictEqual(conversaDe(null).n, 0);
});

test('saída da IA: só campos conhecidos, cor validada e motivo só com cor', () => {
  const r = sanearQualificacao({
    interesse: '  Quer  clarear  ', alergia: 'não', extra: 'não entra',
    cor_sugerida: 'Verde', motivo_cor: 'pediu data para o mês que vem',
  });
  assert.deepStrictEqual(Object.keys(r).sort(), [...QUAL_CAMPOS, 'cor_sugerida', 'motivo_cor'].sort());
  assert.strictEqual(r.interesse, 'Quer clarear');
  assert.strictEqual(r.ja_fez_outra_clinica, '', 'o que ela não disse fica vazio');
  assert.strictEqual(r.cor_sugerida, 'verde');
  assert.strictEqual(r.motivo_cor, 'Pediu data para o mês que vem');
  const sem = sanearQualificacao({ cor_sugerida: 'azul', motivo_cor: 'inventado' });
  assert.strictEqual(sem.cor_sugerida, '');
  assert.strictEqual(sem.motivo_cor, '', 'sem cor válida, sem motivo');
});

test('saída da IA: texto longo é cortado', () => {
  const r = sanearQualificacao({ interesse: 'x'.repeat(400) });
  assert.strictEqual(r.interesse.length, 160);
});
