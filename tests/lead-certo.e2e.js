// Duas pessoas com o mesmo nome (28/12): a ficha de quem está em Esperando abre e registra o lead dessa pessoa,
// nunca o de outra com nome igual achada pela busca por nome. Dados inventados; nada sai para a internet.
// Uso: node tests/lead-certo.e2e.js   (precisa do Playwright com Chromium)
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium, devices } = require('playwright');
const RAIZ = process.env.KF_RAIZ || path.join(__dirname, '..'), KOMMO = 'https://kfclnc979.kommo.com';
const agora = new Date(), iso = d => new Date(d).toISOString(), dia = iso(agora).slice(0, 10);
const it = (id, dados) => ({ id, k: `t${id}`, grupo: 'g', ordem: id, obrigatoria: false, dados, estado: 'aberta', marcado_em: null, marcado_por: null, motivo: null, volta: null, nota: null, atrasada_de: null, ajustes: [] });
// a tarefa 2 é de OUTRA Bia Souza (lead 888): não pode entrar no contexto da IA de quem está esperando (lead 777)
const tarefas = [it(1, { n: 'Ana Lima', x: 'Lead novo', m: 'Oi, Ana! Tudo bem?', lead: '556', nivel: 'agora' }), it(2, { n: 'Bia Souza', x: 'Retorno de botox da outra pessoa', m: 'Oi, Bia!', lead: '888', nivel: 'hoje' })];
const ESPERA = { id: 777, nome: 'Bia Souza', etapa: 'Contato inicial', dono: 'renata', fechado: false, talk: 91, desde: iso(agora - 10 * 60000), horas: 0, minutos: 10, novo: true, conversou: false, negFutura: false, situacao: { janela: { aberta: true, restaMin: 1430 } } };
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
  const pg = await cx.newPage(), erros = [], envios = [], buscas = [], quals = [], ias = [];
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
    if (q.acao === 'kommo') buscas.push(q);
    if (q.acao === 'ia') ias.push(q);
    if (q.acao === 'qualificacao') quals.push(q);
    let o = {};
    if (u.includes('tarefas_abrir')) o = plano();
    else if (q.acao === 'fontes') o = { agenda: { hoje: dia, itens: [] }, pendencias: { itens: [] }, sinais: { aguardando: [ESPERA], semRetorno: [], semPasso: [] } };
    // a busca por nome devolve a OUTRA pessoa de nome igual (lead 888), como aconteceu de verdade
    else if (q.acao === 'kommo') o = { url: `${KOMMO}/leads/detail/888`, lead: 888 };
    else if (q.acao === 'ia') o = { lido: { trecho: 'Posso ter mais informações?' }, r: { abordagens: [{ nome: 'Entender', mensagem: 'Oi, Bia! Claro. O que você gostaria de saber?' }], recomendada: 0 } };
    else if (q.acao === 'qualificacao') o = { rascunho: 'x' };
    else if (u.includes('historico')) o = [];
    return r.fulfill({ status: 200, contentType: 'application/json', headers: H, body: JSON.stringify(o) }).catch(() => {});
  });
  await pg.goto(`http://127.0.0.1:${porta}/?k=teste-chave-123`); await pg.waitForTimeout(900);

  const nome = pg.locator('[data-esp]').first();
  ok(await nome.count() >= 1, 'a pessoa em espera aparece na lista');
  await nome.click(); await pg.waitForTimeout(900);
  const link = pg.locator('#gch a.kommo-abrir[data-cop="gancho"]').first();
  ok(await link.count() === 1, 'a ficha mostra "Copiar e abrir no Kommo"');
  const href = await link.getAttribute('href').catch(() => '');
  ok(href === `${KOMMO}/leads/detail/777`, `o link leva ao lead de quem está esperando (${href})`);
  ok(buscas.length === 0, `com o número do lead, não há busca por nome (${buscas.length})`);
  ok(ias.length === 1 && !JSON.stringify(ias[0]).includes('Retorno de botox'), 'a tarefa de outra pessoa de mesmo nome não entra no pedido à IA');
  const chaves = await pg.evaluate(() => Object.keys(localStorage).flatMap(k => { try { const v = JSON.parse(localStorage.getItem(k)); return v && v.itens ? Object.keys(v.itens) : []; } catch { return []; } }));
  ok(chaves.some(k => k.startsWith('esp:') && k.endsWith(':bia souza:777')), `a resposta guardada leva o número do lead na chave (${chaves.join(' | ')})`);
  const pop = pg.waitForEvent('popup').catch(() => null);
  await link.click(); await pop; await pg.waitForTimeout(800);
  const e = envios[0] || {};
  ok(envios.length === 1 && e.lead === 777, `a cópia fica registrada no lead de quem está esperando (${e.lead})`);
  const bq = pg.locator('#gch [data-a="qual-criar"]').first();
  if (await bq.count()) { await bq.click(); await pg.waitForTimeout(600); ok(quals.length === 1 && Number(quals[0].lead) === 777, `a qualificação vai com o lead de quem está esperando (${quals[0]?.lead})`); }
  else ok(false, 'botão da qualificação não encontrado');
  ok(erros.length === 0, `sem erros na página (${erros.join(' | ') || 'nenhum'})`);
  await b.close(); srv.close();
  console.log(falhas ? `\n${falhas} falha(s)` : '\nTodos os testes passaram.');
  process.exit(falhas ? 1 : 0);
})().catch(err => { console.error(err); process.exit(1); });
