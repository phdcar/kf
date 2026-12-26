// Elástico nas bordas (26/12, Rubber Band): puxar além do fim cede e volta com mola; botões de segurar e gesto de lado ficam fora.
// Usa os mesmos dados inventados de abrir-kommo.e2e.js. Uso: node tests/elastico.e2e.js   (Playwright com Chromium)
const { chromium } = require('playwright');
const { pagina, srv } = require('./abrir-kommo.e2e.js');

async function arrasta(cdp, x, y0, y1, passos = 12) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
  for (let i = 1; i <= passos; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + (y1 - y0) * i / passos }] });
}
const solta = cdp => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
const estado = (pg, sel) => pg.evaluate(s => { const e = document.querySelector(s); if (!e) return null; return { classe: e.classList.contains('elastico'), el: e.style.getPropertyValue('--el'), filho: [...e.children].slice(0, 2).map(c => getComputedStyle(c).translate) }; }, sel);

async function roda(b, porta, nome, fn) {
  const { cx, pg, erros } = await pagina(b, porta);
  try {
    const cdp = await cx.newCDPSession(pg);
    const r = await fn(pg, cdp);
    if (erros.length) return `erro na página: ${erros[0]}`;
    return r || '';
  } catch (e) { return `falhou: ${e.message.split('\n')[0]}`; } finally { await cx.close(); }
}
const CASOS = {
  'tela principal: puxa para baixo no topo e volta': async (pg, cdp) => {
    await arrasta(cdp, 195, 300, 470); await pg.waitForTimeout(120);
    const meio = await estado(pg, 'body'), t = await pg.evaluate(() => getComputedStyle(document.querySelector('.wrap')).translate);
    await solta(cdp); await pg.waitForTimeout(1100);
    const fim = await estado(pg, 'body'), t2 = await pg.evaluate(() => getComputedStyle(document.querySelector('.wrap')).translate);
    if (!meio.classe || !(parseFloat(meio.el) > 20)) return `não cedeu: ${JSON.stringify(meio)}`;
    if (!/[1-9]/.test(t)) return `o conteúdo não se moveu (${t})`;
    if (fim.classe || t2 !== 'none' && !/^0px 0px$|^none$/.test(t2)) return `não voltou: ${t2}`;
    return '';
  },
  'tela principal: puxa para cima no fim e cede para o outro lado': async (pg, cdp) => {
    await pg.evaluate(() => { document.body.scrollTop = document.body.scrollHeight; }); await pg.waitForTimeout(150);
    await arrasta(cdp, 195, 600, 380); await pg.waitForTimeout(120);
    const m = await estado(pg, 'body');
    await solta(cdp);
    const sinal = parseFloat(m.el);
    return m.classe && sinal < -20 ? '' : `esperava cair para cima no fim, veio ${JSON.stringify(m)}`;
  },
  'gesto de lado não aciona o elástico': async (pg, cdp) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 300, y: 400 }] });
    for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 300 - i * 12, y: 402 }] });
    const m = await estado(pg, 'body'); await solta(cdp);
    return m.classe ? 'o gesto de lado puxou a tela' : '';
  },
  'segurar não é afetado pelo arrasto': async (pg, cdp) => {
    // botão de segurar de teste (o mesmo nome de classe dos de verdade) no meio da tela
    const alvo = await pg.evaluate(() => { const b = document.createElement('button'); b.className = 'segurar'; b.textContent = 'Falado'; b.style.cssText = 'position:fixed;left:120px;top:380px;z-index:99'; document.body.append(b); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    
    await arrasta(cdp, alvo.x, alvo.y, alvo.y + 200); await pg.waitForTimeout(100);
    const m = await pg.evaluate(() => [document.querySelector('#hist').classList.contains('elastico'), document.body.classList.contains('elastico')]); await solta(cdp);
    return m.some(Boolean) ? 'o arrasto que começa num botão de segurar moveu a tela' : '';
  },
  'folha da ficha: cede no topo': async (pg, cdp) => {
    await pg.evaluate(() => abrirHist('777', 'Joana Prado')); await pg.waitForTimeout(500);
    await arrasta(cdp, 195, 250, 420); await pg.waitForTimeout(120);
    const m = await estado(pg, '#hist'); await solta(cdp); await pg.waitForTimeout(1100);
    const d = await estado(pg, '#hist');
    if (!m || !m.classe) return `a ficha não cedeu: ${JSON.stringify(m)}`;
    if (d.classe) return 'a ficha não voltou ao limite';
    return '';
  },
};
module.exports = { CASOS };
if (require.main === module) srv.listen(0, async () => {
  const b = await chromium.launch(), porta = srv.address().port; let ruins = 0;
  for (const [nome, fn] of Object.entries(CASOS)) {
    const r = await roda(b, porta, nome, fn); if (r) ruins++;
    console.log(`${r ? '✗' : '✓'} ${nome}${r ? `\n    ${r}` : ''}`);
  }
  await b.close(); console.log(ruins ? `${ruins} falhas` : 'tudo certo'); process.exit(ruins ? 1 : 0);
});
