// "Abrir no Kommo" (25/12): um toque. Confere o endereço do link, a aba que abre e a cópia da mensagem, em cada lugar do botão.
// Dados inventados; nada sai para a internet. Uso: node tests/abrir-kommo.e2e.js   (precisa do Playwright com Chromium)
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium, devices } = require('playwright');
const RAIZ = process.env.KF_RAIZ || path.join(__dirname, '..'), KOMMO = 'https://kfclnc979.kommo.com';
const agora = new Date(), iso = d => new Date(d).toISOString(), dia = iso(agora).slice(0, 10);
const it = (id, dados) => ({ id, k: `t${id}`, grupo: 'g', ordem: id, obrigatoria: false, dados, estado: 'aberta', marcado_em: null, marcado_por: null, motivo: null, volta: null, nota: null, atrasada_de: null, ajustes: [], desfeito: null, eventos: [] });
const tarefas = [it(1, { n: 'Ana Lima', x: 'Lead novo', m: 'Oi, Ana!', lead: '556', nivel: 'agora' }), it(2, { n: 'Bruna Reis Melo', x: 'Retorno', m: 'Oi, Bruna!', nivel: 'hoje' })];
const pessoa = (id, nome, t = []) => ({ id, nome, papel: 'equipe', tarefas: t, plano: { titulo: `Bom dia, ${nome}`, sub: '', dica: '', alertas: globalThis.KF_ALERTAS || [], grupos: [{ id: 'g', l: 'Hoje', c: 'grn', it: t.map(x => ({ ...x.dados, k: x.k })) }] } });
const daqui = new Date(+agora + 3 * 3600e3);
const FONTES = { agenda: { hoje: dia, itens: [{ p: 'Carla Dias Nunes', ini: +daqui, dia, h: '15:00', st: 'marcada', tipo: 'Consulta' }] }, pendencias: { itens: [] }, sinais: { aguardando: [], semRetorno: [], semPasso: [], feitos: 0, em: iso(agora) } };
const plano = eu => ({ hoje: dia, data: dia, agora: iso(agora), eu: { id: eu, nome: eu, papel: eu === 'carlos' ? 'dono' : 'equipe' }, pessoas: [pessoa('renata', 'Renata', tarefas), pessoa('deise', 'Deise'), pessoa('isis', 'Isis'), { ...pessoa('carlos', 'Carlos'), papel: 'dono' }], dono: 'carlos', avaliar: [], avaliadas: [], mandadas: [], voltam: [] });
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(RAIZ, q.url.split('?')[0].replace(/^\/$/, '/index.html')); try { r.setHeader('content-type', tipos[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); } catch (e) { r.statusCode = 404; r.end(); } });

async function pagina(b, porta, op = {}) {
  const cx = await b.newContext(op.computador ? { viewport: { width: 1280, height: 800 } } : { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, ...(op.iphone ? { userAgent: devices['iPhone 15'].userAgent } : {}), ...(op.escala ? { deviceScaleFactor: op.escala } : {}) });  // escala: capturas a 2x (29/12)
  const pg = await cx.newPage(), erros = []; pg.on('pageerror', e => erros.push(e.message)); pg.setDefaultTimeout(4000);
  await cx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `http://127.0.0.1:${porta}` });
  await pg.addInitScript(() => { window.KF_TESTE = { url: 'https://mock.test', key: 'x', atualizarSegundos: 3600 }; });
  if (op.agora) await pg.addInitScript(ms => { window.KF_TESTE.agora = () => ms; }, op.agora);  // relógio fixo para testar horários (29/12)
  const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
  await cx.route(/^https:/, async r => {
    const u = r.request().url();
    if (u.startsWith(KOMMO)) return r.fulfill({ status: 200, contentType: 'text/html', body: 'kommo' });
    if (!u.startsWith('https://mock.test')) return r.abort();
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
    const q = JSON.parse(r.request().postData() || '{}'); let o = {};
    if (u.includes('tarefas_abrir')) o = plano(op.eu || 'renata'); else if (q.acao === 'fontes') o = { ...(globalThis.KF_FONTES || FONTES), ...(globalThis.KF_SINAIS ? { sinais: globalThis.KF_SINAIS } : {}), ...(op.linhaEquipe ? { linhaEquipe: op.linhaEquipe } : {}) };  // fila de espera e aviso de falha de teste (29/12)
    else if (u.includes('historico')) o = [];
    else if (q.acao === 'copias_resumo' && globalThis.KF_COPIAS) o = globalThis.KF_COPIAS;  // painel das cópias (28/12): dados fictícios por caso
    else if (q.acao === 'ia' && globalThis.KF_IA) { await new Promise(s => setTimeout(s, globalThis.KF_IA_ESPERA || 0)); o = globalThis.KF_IA; }
    else if (q.acao === 'contagem_niveis') o = { vip: 12, queen: 4, da_casa: 180, pacientes: 300, pronta: true };  // legenda do Carlos (dados inventados)
    else if (q.acao === 'kommo') o = { url: `${KOMMO}/leads/detail/900` };
    return r.fulfill({ status: 200, contentType: 'application/json', headers: H, body: JSON.stringify(o) }).catch(() => {});
  });
  await pg.goto(`http://127.0.0.1:${porta}/?k=teste-chave-123`); await pg.waitForTimeout(900);
  return { cx, pg, erros };
}
const ficha = (lead, n) => async pg => { await pg.evaluate(([l, x]) => abrirHist(l, x), [lead, n]); await pg.waitForTimeout(500); return '#hist a.kommo-abrir'; };
const quadro = (q, sel, alvo) => async pg => { await pg.evaluate(([k, a]) => abrirQuadro(k, a), [q, alvo]); await pg.waitForTimeout(500); return sel; };
// uma aba por vez: a área de transferência do navegador é só uma, e as cópias se atropelam em paralelo
// url: endereço exato; sem lead, a busca por nome começa como lista e vira o lead quando o Kommo responde
const LUGARES = {
  'ficha, com lead': { abre: ficha('777', 'Joana Prado'), url: `${KOMMO}/leads/detail/777`, copia: false },
  'ficha, só com o nome': { abre: ficha(null, 'Joana Prado'), url: `${KOMMO}/leads/`, prefixo: true, copia: false },
  'cartão do plano, com lead (copia a mensagem)': { abre: quadro('hoje', '#qd .task[data-id="1"] a.kommo-abrir', 1), url: `${KOMMO}/leads/detail/556`, copia: true },
  'cartão do plano, só com o nome (copia)': { abre: quadro('hoje', '#qd .task[data-id="2"] a.kommo-abrir', 2), url: `${KOMMO}/leads/`, prefixo: true, copia: true },
  'cartão Próxima (copia)': { eu: 'deise', abre: async () => '#app .hero a.kommo-abrir', url: `${KOMMO}/leads/`, prefixo: true, copia: true },
  'Confirmar consulta': { eu: 'deise', abre: quadro('agenda', '#g-confirmar a.kommo-abrir'), url: `${KOMMO}/leads/`, prefixo: true, copia: false },
};
async function roda(b, porta, lugar, iphone) {
  const L = LUGARES[lugar];
  const { cx, pg, erros } = await pagina(b, porta, { eu: L.eu, iphone });
  try {
    const sel = await L.abre(pg), alvo = pg.locator(sel).first();
    await alvo.scrollIntoViewIfNeeded();
    if (await pg.locator('.hold[data-abrir], .hold[data-kommo]').count()) return 'ainda existe botão de segurar para abrir o Kommo';
    const href = await alvo.getAttribute('href');
    if (L.prefixo ? !href.startsWith(L.url) : href !== L.url) return `link aponta para ${href}`;
    const aba = cx.waitForEvent('page', { timeout: 4000 }).catch(() => null);
    await alvo.click();  // um toque só
    const nova = await aba;
    if (!nova) return 'o toque não abriu aba nova';
    await nova.waitForTimeout(300);
    if (!nova.url().startsWith(`${KOMMO}/leads/`)) return `aba abriu ${nova.url()}`;
    if (L.copia) {
      await pg.waitForTimeout(300);
      const cop = (await pg.evaluate(() => navigator.clipboard.readText())).trim();
      const msg = (await alvo.evaluate(a => a.closest('.task, .hero')?.querySelector('.msg, .hero-m')?.textContent || '')).trim();
      if (!msg || cop !== msg) return `copiou "${cop.slice(0, 40)}" e a mensagem é "${msg.slice(0, 40)}"`;
    }
    if (erros.length) return `erro na página: ${erros[0]}`;
    return '';
  } catch (e) { return `falhou: ${e.message.split('\n')[0]}`; } finally { await cx.close(); }
}
module.exports = { pagina, srv, LUGARES };
if (require.main === module) srv.listen(0, async () => {
  const b = await chromium.launch(), fila = [], res = {}; let ruins = 0;
  for (const ap of ['iPhone', 'outros']) for (const l of Object.keys(LUGARES)) fila.push([ap, l]);
  await Promise.all(Array.from({ length: 1 }, async () => { for (let x; (x = fila.shift());) (res[x[0]] ??= {})[x[1]] = await roda(b, srv.address().port, x[1], x[0] === 'iPhone'); }));
  for (const c of Object.keys(res)) { const r = Object.entries(res[c]).filter(x => x[1]); ruins += r.length; console.log(`${r.length ? '✗' : '✓'} ${c}${r.map(x => `\n    ${x[0]}: ${x[1]}`).join('')}`); }
  await b.close(); console.log(ruins ? `${ruins} falhas` : 'tudo certo'); process.exit(ruins ? 1 : 0);
});
