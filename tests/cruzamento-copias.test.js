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
vm.runInContext(src.slice(ini, fim) + '\n;this.resultadoCopia=resultadoCopia;this.pesoPermitido=pesoPermitido;this.resumoGrupos=resumoGrupos;this.MIN_GRUPO=MIN_GRUPO;this.respondeuDecidido=respondeuDecidido;this.agendouDecidido=agendouDecidido;this.cobreJanela=cobreJanela;this.classeCopia=classeCopia;this.perguntaSimples=perguntaSimples;this.resumoClasses=resumoClasses;', ctx);
const { resultadoCopia, pesoPermitido, resumoGrupos, MIN_GRUPO, respondeuDecidido, agendouDecidido, cobreJanela, classeCopia, perguntaSimples, resumoClasses } = ctx;
const DIA = 86400, ENVIO = 1_000_000, H = 3600;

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
test('grupo pequeno não mostra taxa e não orienta a IA', () => {
  const g = resumoGrupos([{ tela: 'gancho', ideia: 'ia', situacao: 'espera', origem: 'trafego', abordagem: 'x', n: 12, enviadas: 10, permitidas: 10, respondeu: 6, resp_den: 10, agendou: 0, agen_den: 10 }])[0];
  assert.strictEqual(MIN_GRUPO, 30);
  assert.strictEqual(g.visivel, false);
  assert.strictEqual(g.resposta, null);
  assert.strictEqual(g.orienta, 'ainda não');
});
test('grupo com 30 enviadas mostra taxa e orienta a IA se todas passaram na regra', () => {
  const g = resumoGrupos([{ tela: 'gancho', ideia: 'ia', situacao: 'espera', origem: 'bio', abordagem: 'x', n: 40, enviadas: 30, permitidas: 30, respondeu: 15, resp_den: 30, agendou: 6, agen_den: 30 }])[0];
  assert.strictEqual(g.visivel, true);
  assert.strictEqual(g.resposta, 50);
  assert.strictEqual(g.agendamento, 20);
  assert.strictEqual(g.pagamento, null);
  assert.strictEqual(g.orienta, 'sim');
});
test('texto que viola a regra nunca orienta a IA, mesmo com grupo grande e bom resultado', () => {
  const g = resumoGrupos([{ tela: 'gancho', ideia: 'ia', situacao: 'espera', origem: 'bio', abordagem: 'x', n: 40, enviadas: 40, permitidas: 0, respondeu: 40, resp_den: 40, agendou: 40, agen_den: 40 }])[0];
  assert.strictEqual(g.orienta, 'ainda não');
});
test('dados mistos: taxa usa só o denominador com dado; regra mista não orienta', () => {
  const g = resumoGrupos([{ tela: 'proxima', ideia: 'modelo', situacao: 'proxima', origem: 'casa', abordagem: '', n: 55, enviadas: 40, permitidas: 12, respondeu: 20, resp_den: 30, agendou: 5, agen_den: 25 }])[0];
  assert.strictEqual(g.visivel, true);
  assert.strictEqual(g.resposta, 67);
  assert.strictEqual(g.agendamento, null); // 25 com dado: abaixo do mínimo de 30
  assert.strictEqual(g.orienta, 'ainda não');
});
test('não usada e não enviada não entram no grupo visível (só na contagem de copiadas)', () => {
  const g = resumoGrupos([{ tela: 'proxima', ideia: 'modelo', situacao: 'proxima', origem: 'casa', abordagem: '', n: 80, enviadas: 10, permitidas: 10, respondeu: 5, resp_den: 10, agendou: 1, agen_den: 10 }])[0];
  assert.strictEqual(g.n, 80);
  assert.strictEqual(g.visivel, false);
});
// 1) agendou: agenda lida e pessoa ausente = false; nulo só com falha, nome incompleto ou duas pessoas
test('agenda lida, paciente sem consulta e sem etapa agendada: não agendou (false)', () => {
  assert.strictEqual(agendouDecidido({ resultado: 'usada', envio: ENVIO, etapas: [], agenda: { completo: true, pacientes: 0, futura: false } }), false);
});
test('leitura da agenda falhou, nome incompleto ou duas pessoas com o mesmo nome: nulo', () => {
  assert.strictEqual(agendouDecidido({ resultado: 'usada', envio: ENVIO, etapas: [], agenda: null }), null);
  assert.strictEqual(agendouDecidido({ resultado: 'usada', envio: ENVIO, etapas: [], agenda: { completo: false, pacientes: 0, futura: false } }), null);
  assert.strictEqual(agendouDecidido({ resultado: 'usada', envio: ENVIO, etapas: [], agenda: { completo: true, pacientes: 2, futura: false } }), null);
});
// 2) duas consultas da mesma pessoa: pacientes conta pessoas (id), não consultas, então não vira nulo
test('duas consultas da mesma pessoa não viram nulo: conta pessoas, não consultas', () => {
  // a mesma pessoa com duas consultas antes do envio: pacientes = 1 (id), sem consulta depois do envio: não agendou
  assert.strictEqual(agendouDecidido({ resultado: 'usada', envio: ENVIO, etapas: [], agenda: { completo: true, pacientes: 1, futura: false } }), false);
});
// 3) consulta que já existia antes da cópia não conta; só etapa marcada depois do envio e em 7 dias
test('etapa de agenda marcada depois do envio, em 7 dias: agendou (true)', () => {
  assert.strictEqual(agendouDecidido({ resultado: 'editada', envio: ENVIO, etapas: [ENVIO + 2 * H], agenda: null }), true);
});
test('etapa de agenda que já existia antes do envio não conta', () => {
  assert.strictEqual(agendouDecidido({ resultado: 'usada', envio: ENVIO, etapas: [ENVIO - 5 * DIA], agenda: { completo: true, pacientes: 0, futura: false } }), false);
});
test('etapa depois de 7 dias não conta', () => {
  assert.strictEqual(agendouDecidido({ resultado: 'usada', envio: ENVIO, etapas: [ENVIO + 8 * DIA], agenda: { completo: true, pacientes: 0, futura: false } }), false);
});
test('consulta futura já existente na agenda, sem data de criação: nulo, não true', () => {
  assert.strictEqual(agendouDecidido({ resultado: 'usada', envio: ENVIO, etapas: [], agenda: { completo: true, pacientes: 1, futura: true } }), null);
});
test('falha ao ler os eventos de etapa: nulo', () => {
  assert.strictEqual(agendouDecidido({ resultado: 'usada', envio: ENVIO, etapas: null, agenda: { completo: true, pacientes: 0, futura: false } }), null);
});
test('não usada e não enviada: agendou e respondeu ficam fora (nulo)', () => {
  assert.strictEqual(agendouDecidido({ resultado: 'nao_usada', envio: ENVIO, etapas: [ENVIO + H], agenda: null }), null);
  assert.strictEqual(respondeuDecidido({ entradas: [ENVIO + H], envio: ENVIO, cobre: true }) === true, true); // só vale quando enviada: quem chama não consulta para não usada
});
// 4) respondeu: conta depois do horário do envio, em 7 dias
test('respondeu conta só mensagem depois do envio e em 7 dias', () => {
  assert.strictEqual(respondeuDecidido({ entradas: [ENVIO - H], envio: ENVIO, cobre: true }), false);
  assert.strictEqual(respondeuDecidido({ entradas: [ENVIO + H], envio: ENVIO, cobre: true }), true);
  assert.strictEqual(respondeuDecidido({ entradas: [ENVIO + 8 * DIA], envio: ENVIO, cobre: true }), false);
});
// 5) paginação: sem cobrir a janela e sem resposta, nulo
test('sem resposta e conversa não coberta pela janela: nulo; coberta: não', () => {
  assert.strictEqual(respondeuDecidido({ entradas: [], envio: ENVIO, cobre: false }), null);
  assert.strictEqual(respondeuDecidido({ entradas: [], envio: ENVIO, cobre: true }), false);
});
test('cobertura: última página incompleta ou mensagem anterior ao envio', () => {
  assert.strictEqual(cobreJanela(40, ENVIO + H, ENVIO), true);   // última página com menos de 100: fim da conversa
  assert.strictEqual(cobreJanela(100, ENVIO - H, ENVIO), true);  // alcançou antes do envio
  assert.strictEqual(cobreJanela(100, ENVIO + H, ENVIO), false); // ainda há mensagens antes, sem página para ler
});
// 7) R$ 300 da consulta não tira o peso, mesmo perto de "tratamento"; outro valor perto de "tratamento" tira
test('R$ 300 da consulta perto de "tratamento" continua permitido', () => {
  assert.strictEqual(pesoPermitido('O planejamento do tratamento faz parte da consulta, que custa R$ 300.'), true);
  assert.strictEqual(pesoPermitido('A consulta de R$ 300 é a primeira etapa do tratamento.'), true);
  assert.strictEqual(pesoPermitido('Consulta de R$ 300 e tratamento de R$ 8.000.'), false);
  assert.strictEqual(pesoPermitido('O tratamento custa R$ 3000.'), false);
});

// Classificação (29/12): saída da sugestão e perguntas simples, só categoria
test('saída: usada = enviada igual; editada = com ajuste; não usada e não enviada = não enviada', () => {
  assert.strictEqual(classeCopia('usada'), 'igual');
  assert.strictEqual(classeCopia('editada'), 'ajuste');
  assert.strictEqual(classeCopia('nao_usada'), 'nao_enviada');
  assert.strictEqual(classeCopia('nao_enviada'), 'nao_enviada');
  assert.strictEqual(classeCopia(null), null);
});
test('perguntas simples: endereço, estacionamento, nota fiscal, como funciona; o resto fica de fora', () => {
  assert.strictEqual(perguntaSimples('Qual o endereço da clínica?'), 'endereco');
  assert.strictEqual(perguntaSimples('Fica na Rua Waldemar Falcão, no Edifício Horto Office.'), 'endereco');
  assert.strictEqual(perguntaSimples('Tem estacionamento para a consulta?'), 'estacionamento');
  assert.strictEqual(perguntaSimples('Temos uma vaga na quinta às 14h, serve para você?'), null);  // vaga de horário não é estacionamento
  assert.strictEqual(perguntaSimples('Há vaga para carro no prédio.'), 'estacionamento');
  assert.strictEqual(perguntaSimples('Emite nota fiscal?'), 'nota_fiscal');
  assert.strictEqual(perguntaSimples('Como funciona a consulta com a Dra. Kamila?'), 'como_funciona');
  assert.strictEqual(perguntaSimples('Posso te mostrar um horário nesta semana?'), null);
});
test('resumo de classes: contagem e perguntas simples; porcentagem só com 30 ou mais', () => {
  const pequeno = resumoClasses([
    { resultado: 'usada', pergunta: 'endereco', n: 3 },
    { resultado: 'editada', pergunta: null, n: 2 },
    { resultado: 'nao_usada', pergunta: null, n: 1 },
    { resultado: 'nao_enviada', pergunta: 'nota_fiscal', n: 1 },
  ]);
  assert.strictEqual(pequeno.igual.n, 3);
  assert.strictEqual(pequeno.igual.simples, 3);
  assert.strictEqual(pequeno.ajuste.n, 2);
  assert.strictEqual(pequeno.nao_enviada.n, 2);
  assert.strictEqual(pequeno.nao_enviada.simples, 1);
  assert.strictEqual(pequeno.total, 7);
  assert.strictEqual(pequeno.porcentagem, false);
  const grande = resumoClasses([{ resultado: 'usada', pergunta: null, n: 20 }, { resultado: 'editada', pergunta: null, n: 10 }]);
  assert.strictEqual(grande.porcentagem, true);
});
