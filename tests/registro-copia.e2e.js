// "Aprender com o que foi enviado" (28/12): cada cópia manda à função o lead, a tela, o tipo da ideia, a situação e o texto sem nomes. Dados inventados; nada sai para a internet.
// Uso: node tests/registro-copia.e2e.js   (precisa do Playwright com Chromium)
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium, devices } = require('playwright');
const RAIZ = process.env.KF_RAIZ || path.join(__dirname, '..'), KOMMO = 'https://kfclnc979.kommo.com';
const agora = new Date(), iso = d => new Date(d).toISOString(), dia = iso(agora).slice(0, 10);
const it = (id, dados) => ({ id, k: `t${id}`, grupo: 'g', ordem: id, obrigatoria: false, dados, estado: 'aberta', marcado_em: null, marcado_por: null, motivo: null, volta: null, nota: null, atrasada_de: null, ajustes: [] });
const tarefas = [it(1, { n: 'Ana Lima', x: 'Lead novo', m: 'Oi, Ana! Tudo bem?', lead: '556', nivel: 'agora' })];
const pessoa = (id, nome, t = []) => ({ id, nome, papel: 'equipe', tarefas: t, plano: { titulo: `Bom dia, ${nome}`, sub: '', dica: '', alertas: [], grupos: [{ id: 'g', l: 'Hoje', c: 'grn', it: t.map(x => x.id) }] } });
const plano = () => ({ hoje: dia, data: dia, agora: iso(agora), eu: { id: 'renata', nome: 'Renata', papel: 'equipe' }, pessoas: [pessoa('renata', 'Renata', tarefas), pessoa('deise', 'Deise'), pessoa('isis', 'Isis')], dono: 'carlos', versao: 1 });
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => {
  const f = path.join(RAIZ, q.url.split('?')[0].replace(/^\/$/, '/index.html'));
  try { r.setHeader('content-type', tipos[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); } catch { r.statusCode = 404; r.end(); }
});

(async () => {
  await new Promise(s => srv.listen(0, '127.0.0.1', s));
  const porta = srv.address().port, b = await chromium.launch({ args: ['--no-sandbox'] });
  let falhas = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FALHA', m); if (!c) falhas++; };
  const cx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, ...devices['iPhone 15'], viewport: { width: 390, height: 844 } });
  await cx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `http://127.0.0.1:${porta}` });
  const pg = await cx.newPage(), erros = [], envios = [];
  pg.on('pageerror', e => erros.push(e.message)); pg.setDefaultTimeout(4000);
  await pg.addInitScript(() => { window.KF_TESTE = { url: 'https://mock.test', key: 'x', atualizarSegundos: 3600 }; });
  const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
  await cx.route(/^https:/, async r => {
    const u = r.request().url();
    if (u.startsWith(KOMMO)) return r.fulfill({ status: 200, contentType: 'text/html', body: 'kommo' });
    if (!u.startsWith('https://mock.test')) return r.abort();
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
    const q = JSON.parse(r.request().postData() || '{}');
    if (q.acao === 'registrar_copia') envios.push(q);
    let o = {};
    if (u.includes('tarefas_abrir')) o = plano();
    else if (q.acao === 'fontes') o = { agenda: { hoje: dia, itens: [] }, pendencias: { itens: [] }, sinais: { aguardando: [], semRetorno: [], semPasso: [] } };
    else if (u.includes('historico')) o = [];
    return r.fulfill({ status: 200, contentType: 'application/json', headers: H, body: JSON.stringify(o) }).catch(() => {});
  });
  await pg.goto(`http://127.0.0.1:${porta}/?k=teste-chave-123`); await pg.waitForTimeout(900);

  const link = pg.locator('.hero a.kommo-abrir[data-cop]').first();
  ok(await link.count() === 1, 'próxima ação tem o link de um toque com registro');
  const pop = pg.waitForEvent('popup').catch(() => null);
  await link.click(); await pop; await pg.waitForTimeout(800);
  ok(envios.length === 1, `um toque gera um registro (${envios.length})`);
  const e = envios[0] || {};
  ok(e.acao === 'registrar_copia' && e.lead === 556 && e.tela === 'proxima' && e.ideia === 'modelo', 'registro leva lead, tela e tipo da ideia');
  ok(e.texto === 'Oi, [nome]! Tudo bem?', `o texto vai sem o nome da paciente (${e.texto})`);
  ok(e.situacao === 'proxima', `registro leva a situação em rótulo fechado (${e.situacao})`);
  ok(!JSON.stringify(e).includes('Ana'), 'nenhum pedaço do nome da paciente vai ao registro');
  // origem, situação, abordagem e limpeza de nome da ficha: cobertas por tests/registro-copia.test.js (a ficha não expõe o estado ao teste)
  ok(erros.length === 0, `sem erros na página (${erros.join(' | ') || 'nenhum'})`);
  await b.close(); srv.close();
  console.log(falhas ? `\n${falhas} falha(s)` : '\nTodos os testes passaram.');
  process.exit(falhas ? 1 : 0);
})().catch(err => { console.error(err); process.exit(1); });
