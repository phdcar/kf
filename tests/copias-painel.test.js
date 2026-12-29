// Painel "Resultado das sugestões copiadas" (28/12, só o Carlos): regra de exibição, extraída do código real. Dados fictícios.
// Rodar: node --test tests/copias-painel.test.js
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const ini = app.indexOf('// BEGIN copias-painel (28/12)'), fim = app.indexOf('// END copias-painel');
assert.ok(ini > 0 && fim > ini, 'bloco copias-painel não encontrado');
const ctx = { esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), funcao: async () => ({}), render: () => {}, copiasEm: 0 };
vm.createContext(ctx);
vm.runInContext(app.slice(ini, fim) + '\n;this.copiasHtml=copiasHtml;this.setV=(v,a)=>{copiasV=v;copiasAberto=a;};', ctx);

test('antes de abrir, só o botão, e só o Carlos chega aqui', () => {
  ctx.setV(null, false);
  assert.match(ctx.copiasHtml(), /data-a="copias-abrir"/);
});
test('sem cópia cruzada ainda: aviso de que está começando', () => {
  ctx.setV({ grupos: [], minimo: 30 }, true);
  assert.match(ctx.copiasHtml(), /Ainda estamos começando/);
});
test('grupo pequeno mostra o tamanho e não mostra taxa', () => {
  ctx.setV({ minimo: 30, grupos: [{ tela: 'gancho', ideia: 'ia', situacao: 'espera', origem: 'trafego', abordagem: 'x', n: 12, enviadas: 10, visivel: false, resposta: null, agendamento: null, orienta: 'ainda não' }] }, true);
  const h = ctx.copiasHtml();
  assert.match(h, /poucos casos \(mínimo 30\)/);
  assert.doesNotMatch(h, /%/);
});
test('grupos com a mesma tela e situação não repetem a palavra no nome', () => {
  ctx.setV({ minimo: 30, grupos: [{ tela: 'proxima', ideia: 'modelo', situacao: 'proxima', origem: 'trafego', abordagem: '', n: 22, enviadas: 12, visivel: false, resposta: null, agendamento: null, orienta: 'ainda não' }] }, true);
  const h = ctx.copiasHtml();
  assert.match(h, /<th scope="row">Próxima · tráfego pago<br>/);
  assert.doesNotMatch(h, /trafego|Peso|peso|undefined|Cruzadas/);
});
test('grupo com 30 ou mais mostra taxas e "sem dado" no pagamento', () => {
  ctx.setV({ minimo: 30, grupos: [{ tela: 'gancho', ideia: 'ia', situacao: 'espera_janela_aberta', origem: 'bio', abordagem: 'x', n: 40, enviadas: 35, visivel: true, resposta: 50, agendamento: null, orienta: 'sim' }] }, true);
  const h = ctx.copiasHtml();
  assert.match(h, /<td data-l="Enviadas">35<\/td>/);
  assert.match(h, /50%/);
  assert.match(h, /sem dado/);
  assert.match(h, /Pode orientar a IA/);
  assert.match(h, /data-l="Pode orientar a IA">sim</);
  assert.match(h, /Resultado das sugestões copiadas/);
});
test('nenhum texto, lead ou nome aparece no painel', () => {
  ctx.setV({ minimo: 30, grupos: [{ tela: 'gancho', ideia: 'ia', situacao: 'espera', origem: '', abordagem: 'Curiosidade', n: 40, enviadas: 40, visivel: true, resposta: 10, agendamento: 5, orienta: 'ainda não' }] }, true);
  const h = ctx.copiasHtml();
  assert.doesNotMatch(h, /Oi, |leads\/detail|Ana/);
});

test('classes: contagem sem porcentagem com poucos casos, e nenhum nome', () => {
  ctx.setV({ minimo: 30, grupos: [{ tela: 'proxima', ideia: 'modelo', situacao: 'proxima', origem: 'casa', abordagem: '', n: 5, enviadas: 5, visivel: false, resposta: null, agendamento: null, orienta: 'ainda não' }],
    classes: { igual: { n: 3, simples: 2 }, ajuste: { n: 1, simples: 0 }, nao_enviada: { n: 1, simples: 1 }, total: 5, minimo: 30, porcentagem: false } }, true);
  const h = ctx.copiasHtml();
  assert.match(h, /Como as sugestões saíram/);
  assert.match(h, /Enviada igual/);
  assert.match(h, /data-l="Perguntas simples">2</);
  assert.doesNotMatch(h, /\(\d+%\)/);
  assert.match(h, /Só a contagem/);
});
test('classes: com 30 ou mais, aparece a porcentagem', () => {
  ctx.setV({ minimo: 30, grupos: [{ tela: 'proxima', ideia: 'modelo', situacao: 'proxima', origem: 'casa', abordagem: '', n: 40, enviadas: 40, visivel: true, resposta: 50, agendamento: null, orienta: 'sim' }],
    classes: { igual: { n: 30, simples: 0 }, ajuste: { n: 10, simples: 0 }, nao_enviada: { n: 0, simples: 0 }, total: 40, minimo: 30, porcentagem: true } }, true);
  const h = ctx.copiasHtml();
  assert.match(h, /\(75%\)/);
});
