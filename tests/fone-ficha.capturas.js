// Capturas da ficha com o fone (28/12): Relevo e Clássico, claro e escuro, celular e computador. Dados inventados.
// Uso: node tests/fone-ficha.capturas.js <pasta-de-saida>   (Playwright com Chromium)
const path = require('node:path'), fs = require('node:fs');
const { chromium } = require('playwright');
const { pagina, srv } = require('./abrir-kommo.e2e.js');
const SAIDA = process.argv[2] || path.join(__dirname, '..', 'capturas-fone');
const CASOS = {
  varios: { ouvidos: { paciente: 2, equipe: 1 }, escritos: 1, trecho: 'Oi, tudo bem? Queria entender melhor a consulta com a doutora' },
  um: { ouvidos: { paciente: 1, equipe: 0 }, escritos: 1, trecho: 'Quero saber o valor' },
  soAudio: { ouvidos: { paciente: 1, equipe: 0 }, escritos: 0, trecho: 'Tenho dúvida sobre o procedimento' },
  semAudio: { ouvidos: { paciente: 0, equipe: 0 }, escritos: 1, trecho: 'Quero marcar' },
};
const RESP = c => ({ abordagens: [{ nome: 'Honestidade direta', mensagem: 'Joana, obrigada por contar. A consulta com a Dra. Kamila é o próximo passo.' }, { nome: 'Retomar as áreas', mensagem: 'Joana, podemos retomar as áreas que você quer cuidar?' }], recomendada: 0, doKommo: true, comTexto: true, ...c });
(async () => {
  fs.mkdirSync(SAIDA, { recursive: true });
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  srv.listen(0, async () => {
    const porta = srv.address().port;
    try {
      for (const estilo of ['relevo', 'classico']) for (const cor of ['light', 'dark']) for (const [caso, c] of Object.entries(CASOS)) for (const w of [375, 390, 430]) {
        if (caso !== "varios" && w !== 390) continue;
        const { cx, pg } = await pagina(b, porta, {});
        await pg.setViewportSize({ width: w, height: 844 });
        await pg.emulateMedia({ colorScheme: cor });
        await pg.evaluate(e => localStorage.setItem('kf-plano-prefs', JSON.stringify({ estilo: e })), estilo);
        await pg.reload(); await pg.waitForTimeout(700);
        await pg.waitForFunction(() => !document.querySelector('body > canvas') && !/gota-/.test(document.getElementById('app').className), null, { timeout: 15000 }).catch(() => {});
        await pg.evaluate(() => abrirHist('777', 'Joana Prado')); await pg.waitForTimeout(1800);
        await pg.evaluate(([r, t, ct]) => { gch = { k: 'x', n: 'Joana Prado', lead: '777', esp: null, t: null, r, sel: 0, carregando: false, erro: null, texto: '', qual: null }; desenharGanchos(); }, [RESP(c), null, null]);
        await pg.waitForTimeout(200); await pg.evaluate(([r]) => { gch.r = r; desenharGanchos(); }, [RESP(c)]);
        await pg.waitForTimeout(300);
        const nome = `${estilo}-${cor}-${w}-${caso}`;
        await pg.screenshot({ path: path.join(SAIDA, `${nome}.png`) });
        if (caso === 'varios') {  // prévia sem o trecho repetido, só para oferecer
          await pg.evaluate(() => document.querySelector('.gch-lido-t i')?.remove());
          await pg.screenshot({ path: path.join(SAIDA, `${estilo}-${cor}-${w}-sem-trecho.png`) });
        }
        const g = await pg.evaluate(() => { const r = document.querySelector('.gaveta')?.getBoundingClientRect(); return r ? [Math.round(r.bottom), innerHeight] : null; });
        console.log(nome, 'gaveta fundo/tela:', JSON.stringify(g));
        await cx.close();
      }
    } catch (e) { console.error(e); process.exitCode = 1; }
    await b.close(); srv.close();
  });
})();
