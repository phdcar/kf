// Aviso de falha (29/12): regras de classificação, acumulação por pedido e texto do aviso.
// Rodar: node --experimental-strip-types --test tests/saude.test.mts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classificar, criarAcumulador, textoAviso, linhaEquipe } from '../supabase/functions/kf-tarefas/saude.ts';

test('queda conta: erro de rede, 5xx e 401', () => {
  assert.deepEqual(classificar('kommo', null, '', 'TypeError'), { r: 'falha', c: 'rede' });
  assert.deepEqual(classificar('kommo', 503, ''), { r: 'falha', c: '503' });
  assert.deepEqual(classificar('faccia', 500, ''), { r: 'falha', c: '500' });
  assert.deepEqual(classificar('kommo', 401, ''), { r: 'falha', c: '401' });
});

test('resposta boa conta como ok (incluindo 204)', () => {
  assert.equal(classificar('kommo', 200).r, 'ok');
  assert.equal(classificar('kommo', 204).r, 'ok');
});

test('tempo esgotado do nosso lado não conta como queda', () => {
  assert.equal(classificar('transcricao', null, '', 'AbortError').r, 'nada');
  assert.equal(classificar('transcricao', null, '', 'TimeoutError').r, 'nada');
});

test('403 e 404 numa conversa e 429 de limite são normais: não contam', () => {
  assert.equal(classificar('kommo', 403, '{"erro":"sem acesso"}').r, 'nada');
  assert.equal(classificar('kommo', 404, '').r, 'nada');
  assert.equal(classificar('faccia', 429, 'rate limit').r, 'nada');
});

test('cota esgotada conta, na OpenAI e na Anthropic', () => {
  assert.deepEqual(classificar('transcricao', 429, '{"error":{"code":"insufficient_quota"}}'), { r: 'falha', c: 'cota' });
  assert.deepEqual(classificar('ia', 400, 'Your credit balance is too low to access the API'), { r: 'falha', c: 'cota' });
  assert.equal(classificar('ia', 400, 'pedido inválido').r, 'nada');
});

test('se o serviço respondeu em algum acesso do pedido, a falha não vale', () => {
  const a = criarAcumulador();
  a.resultado('kommo', 'falha', '401');  // primeira chave recusada...
  a.resultado('kommo', 'ok');            // ...e a tentativa pelo domínio da API deu certo
  assert.deepEqual(a.fechar(), [{ s: 'kommo', ok: true }]);
});

test('o acumulador zera a cada pedido e junta ok e falha de serviços diferentes', () => {
  const a = criarAcumulador();
  a.resultado('faccia', 'falha', '503');
  a.resultado('kommo', 'ok');
  a.batimento('rotina-aquecer');
  const ev = a.fechar();
  assert.equal(ev.length, 3);
  assert.deepEqual(ev.find(e => e.s === 'faccia'), { s: 'faccia', ok: false, c: '503' });
  assert.deepEqual(a.fechar(), []);  // o próximo pedido começa limpo
});

test('texto do aviso ao Carlos: sem paciente, sem telefone, só serviço, código e dica', () => {
  const t = textoAviso({ servico: 'kommo', acao: 'falha', codigo: '503' });
  assert.equal(t.titulo, 'Plano KF: Kommo parou');
  assert.match(t.corpo, /código 503/);
  assert.doesNotMatch(t.corpo, /\d{8,}|\+?55|@|https?:/);
  assert.equal(textoAviso({ servico: 'ia', acao: 'volta' }).corpo, 'Voltou a responder. Nada a fazer.');
});

test('rotina parada tem texto próprio, sem código de HTTP', () => {
  const t = textoAviso({ servico: 'rotina-aquecer', acao: 'falha', codigo: 'sem rodar' });
  assert.match(t.titulo, /rotina de 5 minutos/);
  assert.match(t.corpo, /Não rodou no horário esperado/);
});

test('linha da equipe: uma só, na ordem Kommo, Faccia, IA, transcrição; vazia sem falha', () => {
  assert.equal(linhaEquipe([]), '');
  assert.equal(linhaEquipe(null), '');
  assert.match(linhaEquipe(['ia', 'faccia']), /agenda do Faccia/);
  assert.match(linhaEquipe(['transcricao', 'ia']), /IA/);
  assert.match(linhaEquipe(['rotina-aquecer']), /^$/);  // rotina não aparece para a equipe
  const linha = linhaEquipe(['kommo', 'faccia', 'ia', 'transcricao']);
  assert.doesNotMatch(linha, /\d/);  // sem números
});

test('cota esgotada na OpenAI e na Anthropic diz o que fazer, sem dado de paciente', () => {
  const o = textoAviso({ servico: 'transcricao', acao: 'falha', codigo: 'cota' });
  assert.match(o.titulo, /sem saldo/);
  assert.match(o.corpo, /Recarregue o crédito da OpenAI/);
  const a = textoAviso({ servico: 'ia', acao: 'falha', codigo: 'cota' });
  assert.match(a.corpo, /Recarregue o crédito da Anthropic/);
});
