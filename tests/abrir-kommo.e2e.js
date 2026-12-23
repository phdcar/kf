// "Abrir no Kommo" de verdade: segura com toque, solta e confere o endereço que abriu, em todos os lugares do botão.
// Dados inventados; nada sai para a internet. Uso: node tests/abrir-kommo.e2e.js   (precisa do Playwright com Chromium)
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium, devices } = require('playwright');
const RAIZ = process.env.KF_RAIZ || path.join(__dirname, '..'), KOMMO = 'https://kfclnc979.kommo.com', SEGURA = 1900;
const agora = new Date(), iso = d => new Date(d).toISOString(), dia = iso(agora).slice(0, 10);
const it = (id, dados) => ({ id, k: `t${id}`, grupo: 'g', ordem: id, obrigatoria: false, dados, estado: 'aberta', marcado_em: null, marcado_por: null, motivo: null, volta: null, nota: null, atrasada_de: null, ajustes: [], desfeito: null, eventos: [] });
const tarefas = [it(1, { n: 'Ana Lima', x: 'Lead novo', m: 'Oi, Ana!', lead: '556', nivel: 'agora' }), it(2, { n: 'Bruna Reis Melo', x: 'Retorno', m: 'Oi, Bruna!', nivel: 'hoje' })];
const pessoa = (id, nome, t = []) => ({ id, nome, papel: 'equipe', tarefas: t, plano: { titulo: `Bom dia, ${nome}`, sub: '', dica: '', alertas: [], grupos: [{ id: 'g', l: 'Hoje', c: 'grn', it: t.map(x => ({ ...x.dados, k: x.k })) }] } });
const daqui = new Date(+agora + 3 * 3600e3);
const FONTES = { agenda: { hoje: dia, itens: [{ p: 'Carla Dias Nunes', ini: +daqui, dia, h: '15:00', st: 'marcada', tipo: 'Consulta' }] }, pendencias: { itens: [] }, sinais: { aguardando: [], semRetorno: [], semPasso: [], feitos: 0, em: iso(agora) } };
const plano = eu => ({ hoje: dia, data: dia, agora: iso(agora), eu: { id: eu, nome: eu, papel: 'equipe' }, pessoas: [pessoa('renata', 'Renata', tarefas), pessoa('deise', 'Deise'), pessoa('isis', 'Isis')], dono: 'carlos', avaliar: [], avaliadas: [], mandadas: [], voltam: [] });
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(RAIZ, q.url.split('?')[0].replace(/^\/$/, '/index.html')); try { r.setHeader('content-type', tipos[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); } catch (e) { r.statusCode = 404; r.end(); } });

async function pagina(b, porta, op = {}) {
  const cx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, ...(op.iphone ? { userAgent: devices['iPhone 15'].userAgent } : {}) });
  const pg = await cx.newPage(), erros = []; pg.on('pageerror', e => erros.push(e.message)); pg.setDefaultTimeout(4000);
  await pg.addInitScript(o => { window.KF_TESTE = { url: 'https://mock.test', key: 'x', atualizarSegundos: 3600 }; window.__open = 0; window.open = () => { __open++; return null; }; if (o.bloqueia) addEventListener('click', e => { if (e.target.target === '_blank') e.preventDefault(); }, true); }, op);
  const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
  await cx.route(/^https:/, async r => {
    const u = r.request().url();
    if (u.startsWith(KOMMO)) return r.fulfill({ status: 200, contentType: 'text/html', body: 'kommo' });
    if (!u.startsWith('https://mock.test')) return r.abort();
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
    const q = JSON.parse(r.request().postData() || '{}'); let o = {};
    if (u.includes('tarefas_abrir')) o = plano(op.eu || 'renata'); else if (q.acao === 'fontes') o = FONTES; else if (u.includes('historico')) o = [];
    else if (q.acao === 'kommo') { await new Promise(s => setTimeout(s, op.lento || 100)); o = { url: `${KOMMO}/leads/detail/900` }; }
    return r.fulfill({ status: 200, contentType: 'application/json', headers: H, body: JSON.stringify(o) }).catch(() => {});
  });
  await pg.goto(`http://127.0.0.1:${porta}/?k=teste-chave-123`); await pg.waitForTimeout(900);
  const cdp = await cx.newCDPSession(pg), toque = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
  return { cx, pg, erros, toque };
}
const ficha = (lead, n) => async pg => { await pg.evaluate(([l, x]) => abrirHist(l, x), [lead, n]); await pg.waitForTimeout(500); return '#hist .hold'; };
const quadro = (q, sel, alvo) => async pg => { await pg.evaluate(([k, a]) => abrirQuadro(k, a), [q, alvo]); await pg.waitForTimeout(500); return sel; };
const LUGARES = {
  'ficha, com lead': { abre: ficha('777', 'Joana Prado'), url: `${KOMMO}/leads/detail/777` },
  'ficha, só com o nome': { abre: ficha(null, 'Joana Prado'), url: `${KOMMO}/leads/detail/900` },
  'cartão do plano, com lead': { abre: quadro('hoje', '#qd .task[data-id="1"] .hold', 1), url: `${KOMMO}/leads/detail/556` },
  'cartão do plano, só com o nome': { abre: quadro('hoje', '#qd .task[data-id="2"] .hold', 2), url: `${KOMMO}/leads/detail/900` },
  'cartão Próxima': { eu: 'deise', abre: async () => '#app .hero .hold', url: `${KOMMO}/leads/detail/900` },
  'Confirmar consulta': { eu: 'deise', abre: quadro('agenda', '#g-confirmar .hold'), url: `${KOMMO}/leads/detail/900` },
};
const atualiza = pg => pg.evaluate(() => render());  // o que a página faz sozinha a cada 20 s ou 2 min
const CENAS = {
  'segurar e soltar': { abre: true },
  'soltar antes não abre': { solta: 500, abre: false },
  'rolar a página com o dedo no botão não abre': { cedo: (pg, t, p) => t('touchMove', { x: p.x, y: p.y - 40 }), abre: false },
  'o dedo treme 20 px enquanto segura': { meio: (pg, t, p) => t('touchMove', { x: p.x + 16, y: p.y - 12 }), abre: true },
  'página se atualiza enquanto segura': { meio: atualiza, abre: true },
  'página se atualiza com "Solte para abrir" na tela': { fim: atualiza, abre: true },
  'o dedo escorrega um pouco depois de completar': { fim: (pg, t, p) => t('touchMove', { x: p.x + 14, y: p.y + 9 }), abre: true },
  'Kommo demora 3 s para achar o lead': { op: { lento: 3000 }, abre: true, qualquer: true },
  'o iPhone cancela o toque depois de completar': { fim: (pg, t) => t('touchCancel'), link: true },
  'o navegador bloqueia a janela': { op: { bloqueia: true }, link: true, soOutros: true },
};
async function roda(b, porta, lugar, cena, iphone) {
  const L = LUGARES[lugar], C = CENAS[cena], { cx, pg, erros, toque } = await pagina(b, porta, { ...C.op, eu: L.eu, iphone });
  try {
    const sel = await L.abre(pg), alvo = pg.locator(sel).first(); await alvo.scrollIntoViewIfNeeded();
    const r = await alvo.boundingBox(), p = { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    await toque('touchStart', p); if (C.cedo) { await pg.waitForTimeout(60); await C.cedo(pg, toque, p); } await pg.waitForTimeout(C.solta || 700);
    if (!C.solta) { if (C.meio) await C.meio(pg, toque, p); await pg.waitForTimeout(SEGURA - 700); if (C.fim) await C.fim(pg, toque, p); }
    await toque('touchEnd').catch(() => {}); await pg.waitForTimeout(C.link ? 2800 : 700);
    // no iPhone, a mesma janela vai ao Kommo e nenhuma outra abre; nos outros, uma aba nova e o Tarefas fica onde estava
    const novas = cx.pages().filter(x => x !== pg).map(x => x.url()), foi = pg.url().startsWith(KOMMO) ? [pg.url()] : [];
    if (iphone ? novas.length : foi.length) return `abriu no lugar errado: ${novas.concat(foi)}`;
    if (!foi.length && await pg.evaluate(() => window.__open)) return 'usou window.open';
    const abas = novas.concat(foi);
    if (erros.length) return `erro na página: ${erros[0]}`;
    if (C.abre === false) return abas.length ? `abriu ${abas}` : '';
    if (C.link) { const h = await pg.evaluate(() => [...document.querySelectorAll('a.seg-link')].filter(a => a.offsetParent).map(a => a.href)); return h.length && h.every(x => x.startsWith(KOMMO + '/leads/')) ? '' : `sem link de reserva (${h}; abas ${abas})`; }
    return abas.length === 1 && (abas[0] === L.url || (C.qualquer && abas[0].startsWith(KOMMO + '/leads/'))) ? '' : `abriu ${JSON.stringify(abas)}`;
  } catch (e) { return `falhou: ${e.message.split('\n')[0]}`; } finally { await cx.close(); }
}
module.exports = { pagina, srv, LUGARES };
if (require.main === module) srv.listen(0, async () => {
  const b = await chromium.launch(), fila = [], res = {}; let ruins = 0;
  for (const ap of ['iPhone', 'outros']) for (const c of Object.keys(CENAS)) if (!(ap === 'iPhone' && CENAS[c].soOutros)) for (const l of Object.keys(LUGARES)) fila.push([ap, c, l]);
  await Promise.all(Array.from({ length: 8 }, async () => { for (let x; (x = fila.shift());) ((res[`${x[0]}: ${x[1]}`] ??= {})[x[2]] = await roda(b, srv.address().port, x[2], x[1], x[0] === 'iPhone')); }));
  for (const c of Object.keys(res)) { const r = Object.entries(res[c]).filter(x => x[1]); ruins += r.length; console.log(`${r.length ? '✗' : '✓'} ${c}${r.map(x => `\n    ${x[0]}: ${x[1]}`).join('')}`); }
  await b.close(); console.log(ruins ? `${ruins} falhas` : 'tudo certo'); process.exit(ruins ? 1 : 0);
});
