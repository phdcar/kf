// Horários possíveis do Faccia (29/12): só leitura, nunca "livre". Dados fictícios.
// Rodar: node --test tests/horarios-possiveis.test.js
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
// addDia é a função de data do próprio arquivo (linha única), copiada aqui como está
// o bloco tem tipos (TypeScript): transpila como o teste de cruzamento faz
let ts = null;
for (const c of ['typescript', '/opt/node-tools/node_modules/typescript']) { try { ts = require(c); break; } catch (e) {} }
assert.ok(ts, 'precisa do pacote typescript para ler o bloco');
const bloco = trecho('// BEGIN horarios-possiveis', '// END horarios-possiveis');
const js = ts.transpileModule(bloco, { compilerOptions: { target: 99, module: 99 } }).outputText;
vm.runInContext(
  "const addDia = (s, n) => new Date(Date.parse(s + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);\n" +
  js + '\n;this.horariosPossiveis=horariosPossiveis;this.leituraCompleta=leituraCompleta;this.podeOferecerHorario=podeOferecerHorario;',
  ctx);
const { horariosPossiveis, leituraCompleta, podeOferecerHorario } = ctx;
// resultados vêm de outro contexto (vm): converte para comparar
const run = (...a) => JSON.parse(JSON.stringify(horariosPossiveis(...a)));

// 2027-01-04 é segunda-feira. Expediente fictício: seg e qua, 09:00 às 12:00, consulta de 90 min, folga de 30 min.
const CFG = { dias: [1, 3], inicio: '09:00', fim: '12:00', duracaoMin: 90, intervaloMin: 30, antecedenciaMin: 0, feriados: [], bloqueios: [] };

test('sem configuração, nada é sugerido', () => {
  assert.deepStrictEqual(run([], '2027-01-04', '2027-01-10', '2027-01-01 00:00', null), []);
});

test('só nos dias configurados, em passos de duração mais folga', () => {
  const r = run([], '2027-01-04', '2027-01-10', '2027-01-01 00:00', CFG, 10);
  assert.deepStrictEqual(r, [
    { dia: '2027-01-04', h: '09:00' },  // seg: só 09:00 cabe (11:00 + 90 min passa de 12:00)
    { dia: '2027-01-06', h: '09:00' },  // qua
  ]);
});

test('agendamento marcado tira o horário que se sobrepõe', () => {
  const oc = [{ dia: '2027-01-04', h: '09:00', fim: '10:30' }];
  const r = run(oc, '2027-01-04', '2027-01-04', '2027-01-01 00:00', CFG);
  assert.deepStrictEqual(r, []);  // único horário de seg cabia só em 09:00
});

test('agendamento sem fim ocupa a duração da consulta', () => {
  const oc = [{ dia: '2027-01-06', h: '09:30', fim: '' }];
  const r = run(oc, '2027-01-06', '2027-01-06', '2027-01-01 00:00', CFG);
  assert.deepStrictEqual(r, []);  // 09:00 choca com 09:30; 11:00 não cabe (até 12:30 > 12:00)
});

test('bloqueio fixo (ex.: almoço por dia da semana) tira o horário', () => {
  const cfg = { ...CFG, bloqueios: [{ de: '09:00', ate: '10:00', dias: [3] }] };
  const r = run([], '2027-01-06', '2027-01-06', '2027-01-01 00:00', cfg);
  assert.deepStrictEqual(r, []);
});

test('horário anterior ao prazo mínimo não é oferecido', () => {
  const r = run([], '2027-01-04', '2027-01-04', '2027-01-04 10:00', CFG);
  assert.deepStrictEqual(r, []);
});

test('sobreposição parcial de agendamento tira o horário', () => {
  const oc = [{ dia: '2027-01-04', h: '10:00', fim: '10:30' }];  // corta o fim da consulta das 09:00 às 10:30
  assert.deepStrictEqual(run(oc, '2027-01-04', '2027-01-04', '2027-01-01 00:00', CFG), []);
});

test('uma opção por dia: as sugestões se espalham', () => {
  const cfg = { ...CFG, dias: [1], duracaoMin: 60, intervaloMin: 0 };  // seg 09:00, 10:00, 11:00 cabem
  assert.deepStrictEqual(run([], '2027-01-04', '2027-01-10', '2027-01-01 00:00', cfg, 10), [{ dia: '2027-01-04', h: '09:00' }]);
  assert.deepStrictEqual(run([], '2027-01-04', '2027-01-10', '2027-01-01 00:00', cfg, 10, false).length, 3);
});

test('antecedência mínima: horário antes do prazo não sai', () => {
  // antes = 2027-01-04 10:00: a consulta das 09:00 de seg não serve; qua 06/01 serve
  assert.deepStrictEqual(run([], '2027-01-04', '2027-01-06', '2027-01-04 10:00', CFG), [{ dia: '2027-01-06', h: '09:00' }]);
});

test('feriado fixo e móvel são pulados', () => {
  const cfg = { ...CFG, dias: [5], feriados: ['01-01', '2027-02-12'] };  // sexta
  // 2027-01-01 é sexta e feriado; 2027-01-08 é sexta e vale
  assert.deepStrictEqual(run([], '2027-01-01', '2027-01-08', '2027-01-01 00:00', cfg), [{ dia: '2027-01-08', h: '09:00' }]);
});

test('virada do ano: 31/12 e 07/01 contam; 01/01 (sexta) é feriado', () => {
  // 2026-12-31 é quinta; 2027-01-01 sexta; 2027-01-07 quinta; 2027-01-08 sexta
  const cfg = { ...CFG, dias: [4, 5], feriados: ['01-01'] };
  assert.deepStrictEqual(
    run([], '2026-12-31', '2027-01-08', '2026-12-31 00:00', cfg, 10),
    [{ dia: '2026-12-31', h: '09:00' }, { dia: '2027-01-07', h: '09:00' }, { dia: '2027-01-08', h: '09:00' }],
  );
});

test('leitura com 100 itens e sem cursor é tratada como incompleta', () => {
  const cem = Array.from({ length: 100 }, () => ({}));
  assert.strictEqual(leituraCompleta(cem, null), false);
  assert.strictEqual(leituraCompleta(cem, 'abc'), true);
  assert.strictEqual(leituraCompleta([{}, {}], null), true);
  assert.strictEqual(leituraCompleta(null, null), false);
});

// Sinal da IA (29/12): o servidor transforma os campos de triagem em verdadeiro/falso. Os três casos de conversa
// (curso, preço sem interesse, "tem vaga sexta?") dependem do modelo: esta parte só confere a regra com as saídas.
test('pedido de curso não oferece horário', () => {
  assert.strictEqual(podeOferecerHorario({ assunto: 'curso', quer_agendar: 'sim' }), false);
});

test('preço sem interesse em marcar não oferece horário', () => {
  assert.strictEqual(podeOferecerHorario({ assunto: 'consulta', quer_agendar: 'nao' }), false);
});

test('"tem vaga sexta?" oferece horário', () => {
  assert.strictEqual(podeOferecerHorario({ assunto: 'consulta', quer_agendar: 'sim' }), true);
});

test('resposta sem o campo (versão antiga ou falha) é não', () => {
  assert.strictEqual(podeOferecerHorario({ conduta: 'x', abordagens: [] }), false);
  assert.strictEqual(podeOferecerHorario(null), false);
  assert.strictEqual(podeOferecerHorario({ assunto: 'consulta', quer_agendar: 'talvez' }), false);
});
