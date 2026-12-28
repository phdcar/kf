// Fade das abas (Carlos, 28/12): Hoje, Panorama, Mais e os nomes trocam só com opacidade, nos dois desenhos; a gota fica só na entrada.
// Dados inventados. Uso: node tests/fade-abas.e2e.js   (Playwright com Chromium)
const { chromium } = require('playwright');
const { pagina, srv } = require('./abrir-kommo.e2e.js');

const ver = pg => pg.evaluate(() => {
  const app = document.getElementById('app'), s = [...document.querySelectorAll('.tela-sai')], ids = [...document.querySelectorAll('[id]')].map(e => e.id);
  return { op: +getComputedStyle(app).opacity, saem: s.map(e => +getComputedStyle(e).opacity), topo: app.getBoundingClientRect().top, alto: document.body.scrollHeight, y: document.body.scrollTop, largo: document.body.scrollWidth <= document.body.clientWidth, caixas: document.querySelectorAll('.telas-saem').length, tela: document.querySelectorAll('body > canvas').length, dup: ids.filter((x, i) => ids.indexOf(x) !== i), anims: app.getAnimations().length, t: getComputedStyle(app).transform, filtro: getComputedStyle(app).filter };
});
const doFade = `[document.getElementById('app'), ...document.querySelectorAll('.tela-sai')].flatMap(e => e.getAnimations()).filter(a => a.effect.getKeyframes().some(k => 'opacity' in k))`;
const instante = (pg, x) => pg.evaluate(`${doFade}.map(a => { a.pause(); const d = a.effect.getComputedTiming().duration; a.currentTime = d * ${x}; return d; })`);
const acaba = async pg => { await pg.evaluate(`${doFade}.forEach(a => a.finish())`); await pg.waitForTimeout(120); };
const quieto = pg => pg.waitForFunction(() => !document.querySelector('body > canvas,.telas-saem') && !/gota-/.test(document.getElementById('app').className), null, { timeout: 15000 });

async function caso(b, porta, estilo, eu, computador) {
  const { cx, pg, erros } = await pagina(b, porta, { eu, computador }), f = [];
  const quer = (ok, m) => { if (!ok) f.push(m); };
  pg.setDefaultTimeout(15000);
  const segura = v => pg.evaluate(x => { window.segura = x; }, v);  // fade parado no começo, para não depender da velocidade da máquina
  const toca = async l => { if (computador) await l.click(); else await l.tap(); };
  try {
    await pg.evaluate(e => localStorage.setItem('kf-plano-prefs', JSON.stringify({ estilo: e })), estilo);
    await pg.addInitScript(() => { window.viuGota = false; const an = Element.prototype.animate; Element.prototype.animate = function (...x) { const a = an.apply(this, x); if (window.segura) a.pause(); return a; }; const o = new MutationObserver(() => { if (document.querySelector('body > canvas')) window.viuGota = true; }); o.observe(document, { childList: true, subtree: true }); });
    await pg.reload(); await pg.waitForTimeout(700); await quieto(pg);
    quer(await pg.evaluate(() => window.viuGota) === (estilo === 'relevo'), 'gota da entrada mudou');
    await pg.evaluate(() => { window.viuGota = false; });
    const abas = pg.locator('#app .abas button'), n = await abas.count();
    quer(n >= 2, `abas: ${n}`);
    await segura(true);
    for (let i = 1; i <= n; i++) {
      const alvo = abas.nth(i % n), nome = await alvo.innerText();
      await pg.evaluate(() => { document.body.scrollTop = 40; }); await pg.waitForTimeout(60);
      const antes = await ver(pg);
      await toca(alvo);
      const d = await instante(pg, .5), m = await ver(pg);
      quer(d.length === 2 && d.every(x => x === 260), `${nome}: tempos ${d}`);
      quer(m.saem.length === 1 && Math.abs(m.op + m.saem[0] - 1) < .02 && m.op > .1 && m.op < .95, `${nome}: opacidades ${m.op} e ${m.saem}`);
      quer(m.t === 'none' && m.filtro === 'none' && m.largo, `${nome}: tem movimento, borrão ou sobra lateral`);
      quer(!m.dup.length, `${nome}: id repetido ${m.dup}`);
      quer(await alvo.getAttribute('aria-selected') === 'true', `${nome}: não marcou a aba`);
      const alinhada = await pg.evaluate(() => { const [a, z] = ['#app .abas', '.tela-sai .abas'].map(s => document.querySelector(s).getBoundingClientRect()); return Math.abs(a.top - z.top) + Math.abs(a.left - z.left) + Math.abs(a.width - z.width); });
      if (m.y === antes.y) quer(alinhada < 1, `${nome}: seletor fora do lugar por ${alinhada}`);
      await acaba(pg); const z = await ver(pg);
      quer(z.op === 1 && !z.caixas && !z.anims, `${nome}: sobrou fade ${JSON.stringify(z)}`);
      quer(z.alto === m.alto && z.y === m.y && Math.abs(z.topo - m.topo) < .5, `${nome}: pulou, altura ${m.alto} e ${z.alto}, rolagem ${m.y} e ${z.y}`);
      // até 12 px: o Panorama do Carlos cresce um pouco depois de pronto, quando as cópias chegam
      quer(Math.abs(z.y - Math.min(antes.y, Math.max(0, z.alto - await pg.evaluate(() => document.body.clientHeight)))) <= 12, `${nome}: rolagem ${antes.y} virou ${z.y}`);
    }
    await segura(false);
    // trocas rápidas: não empilha e termina limpo, na última aba tocada
    for (let i = 0; i < 8; i++) { await pg.evaluate(k => document.querySelectorAll('#app .abas button')[k].click(), i % n); await pg.waitForTimeout(35); const r = await ver(pg); quer(r.saem.length <= 3 && r.caixas === 1, `rápidas: ${r.saem.length} telas`); }
    await pg.waitForTimeout(700); let r = await ver(pg);
    quer(r.op === 1 && !r.caixas && !r.anims, `rápidas não terminaram: ${JSON.stringify(r)}`);
    quer(await abas.nth(7 % n).getAttribute('aria-selected') === 'true', 'rápidas: aba errada');
    // tocar outra aba no meio do fade: o toque chega na tela nova
    await segura(true); await toca(abas.nth(0)); await instante(pg, .3); await segura(false); await toca(abas.nth(1)); await pg.waitForTimeout(600);
    quer(await abas.nth(1).getAttribute('aria-selected') === 'true' && !(await ver(pg)).caixas, 'toque no meio do fade se perdeu');
    // nomes: volta ao topo e troca com o mesmo fade
    const nomes = pg.locator('#nav a:not(.on)');
    if (eu === 'carlos') {
      await segura(true);
      await pg.evaluate(() => { document.body.scrollTop = 60; }); await pg.waitForTimeout(60);
      const quem = await nomes.first().innerText(); await toca(nomes.first());
      await pg.waitForFunction(() => document.querySelector('.tela-sai'), null, { timeout: 3000 }).catch(() => f.push('nome: sem fade'));
      await instante(pg, .5); const m = await ver(pg);
      quer(m.y === 0 && Math.abs(m.op + m.saem[0] - 1) < .02, `nome: rolagem ${m.y}, opacidades ${m.op} e ${m.saem}`);
      quer((await pg.locator('#nav a.on').innerText()).trim() === quem.trim(), 'nome: não trocou');
      await acaba(pg); await pg.waitForTimeout(500); r = await ver(pg); quer(r.op === 1 && !r.caixas && r.alto === m.alto, 'nome: não terminou');
      await segura(false);
    }
    quer(!(await pg.evaluate(() => window.viuGota)), 'a gota apareceu na troca');
    // menos movimento: troca direto
    await pg.emulateMedia({ reducedMotion: 'reduce' }); await toca(pg.locator('#app .abas button').nth(1));
    r = await ver(pg); quer(r.op === 1 && !r.caixas && !r.tela, 'menos movimento: animou');
    if (erros.length) f.push(erros[0]);
  } catch (e) { f.push(e.message.split('\n')[0]); } finally { await cx.close(); }
  return f;
}
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const porta = srv.address().port;
  const b = await chromium.launch({ args: ['--no-sandbox'] }); let ruins = 0;
  const fila = []; for (const e of ['classico', 'relevo']) for (const eu of ['renata', 'carlos']) for (const pc of [false, true]) fila.push([e, eu, pc]);
  while (fila.length) await Promise.all(fila.splice(0, 4).map(async ([e, eu, pc]) => { const f = await caso(b, porta, e, eu, pc), n = `${eu} (${e}${pc ? ', computador' : ''})`; if (f.length) ruins++; console.log(f.length ? `FALHA ${n}: ${f.join('; ')}` : `ok ${n}`); }));
  await b.close(); srv.close(); process.exit(ruins ? 1 : 0);
})();
