// Capturas do aviso de falha para a equipe (29/12): linha gentil em 390 px, Clássico e Relevo, claro e escuro,
// com e sem aviso, na tela da Renata e na do Carlos. Dados inventados. Escala 2x (é o que a pessoa vê).
// Uso: node tests/aviso-falha.capturas.js <pasta-de-saida>   (Playwright com Chromium)
const path = require('node:path'), fs = require('node:fs');
const { chromium } = require('playwright');
const { pagina, srv } = require('./abrir-kommo.e2e.js');
const SAIDA = process.argv[2] || path.join(__dirname, '..', 'capturas-aviso-falha');
const LINHA = 'A agenda do Faccia pode estar atrasada. Confirme a consulta no próprio Faccia antes de combinar.';
(async () => {
  fs.mkdirSync(SAIDA, { recursive: true });
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  srv.listen(0, async () => {
    const porta = srv.address().port;
    try {
      for (const estilo of ['relevo', 'classico']) for (const cor of ['light', 'dark'])
        for (const [eu, nome] of [['renata', 'renata'], ['carlos', 'carlos']]) for (const com of [true, false]) {
          const { cx, pg } = await pagina(b, porta, { escala: 2, eu, linhaEquipe: com ? LINHA : undefined });
          await pg.emulateMedia({ colorScheme: cor });
          await pg.evaluate(e => localStorage.setItem('kf-plano-prefs', JSON.stringify({ estilo: e })), estilo);
          await pg.reload(); await pg.waitForTimeout(900);
          await pg.waitForFunction(() => !document.querySelector('body > canvas') && !/gota-/.test(document.getElementById('app').className), null, { timeout: 15000 }).catch(() => {});
          await pg.waitForTimeout(900);
          const arq = `${estilo}-${cor}-${nome}-${com ? 'com-aviso' : 'sem-aviso'}.png`;
          await pg.screenshot({ path: path.join(SAIDA, arq) });
          const m = await pg.evaluate(() => { const el = document.querySelector('.saude-av'); if (!el) return null; const r = el.getBoundingClientRect(); return { larg: Math.round(r.width), x: Math.round(r.left), topo: Math.round(r.top), linhas: Math.round(r.height / parseFloat(getComputedStyle(el).lineHeight)), estouro: el.scrollWidth > el.clientWidth }; });
          console.log(arq, JSON.stringify(m));
          await cx.close();
        }
    } catch (e) { console.error(e); process.exitCode = 1; }
    await b.close(); srv.close();
  });
})();
