// Fade das janelas (Carlos, 28/12): toda janela abre e fecha só com opacidade, junto com o véu, nos dois desenhos.
// Dados inventados. Uso: node tests/fade-janelas.e2e.js   (Playwright com Chromium)
const { chromium } = require('playwright');
const { pagina, srv } = require('./abrir-kommo.e2e.js');

const JANELAS = {
  qd: [() => abrirQuadro('hoje'), () => fecharQuadro()],
  hist: [() => abrirHist('777', 'Joana Prado'), () => fecharHist()],
  folha: [() => abrirFolha(), () => fecharFolha()],
  iaf: [() => abrirIA(), () => fecharIA()],
  gav: [() => { const b = document.createElement('div'); b.className = 'task'; b.dataset.id = '1'; b.innerHTML = '<button data-a="adiar"></button>'; document.body.append(b); b.firstChild.click(); b.remove(); }, () => fecharGaveta()],
  arv: [() => { abrirIA(); document.querySelector('#iaex [data-arv-no]').click(); }, () => document.querySelector('#arv [data-v=fechar]').click()],
};
const ver = (pg, id) => pg.evaluate(i => {
  const e = document.getElementById(i), v = document.getElementById('veu'), c = getComputedStyle(e), r = e.getBoundingClientRect();
  return { escondida: e.hidden, op: +c.opacity, veu: v.hidden ? 0 : +getComputedStyle(v).opacity, caixa: [r.x, r.y, r.width, r.height].map(Math.round).join(), t: c.transform, corte: c.clipPath, filtro: c.filter, tela: document.querySelectorAll('body > canvas').length };
}, id);
// para as animações da janela e do véu num instante exato, para não depender da velocidade da máquina
const instante = (pg, id, f) => pg.evaluate(([i, x]) => ['veu', i].map(k => { const a = document.getElementById(k).getAnimations().find(n => n.transitionProperty === 'opacity'); if (!a) return null; a.pause(); a.currentTime = a.effect.getComputedTiming().duration * x; return a.effect.getComputedTiming().duration; }), [id, f]);
const anda = (pg, id) => pg.evaluate(i => ['veu', i].forEach(k => document.getElementById(k).getAnimations().forEach(a => a.finish())), id);

async function caso(b, porta, estilo, id, computador) {
  const { cx, pg, erros } = await pagina(b, porta, { computador }), [abre, fecha] = JANELAS[id], f = [];
  const quer = (ok, m) => { if (!ok) f.push(m); };
  try {
    await pg.evaluate(e => localStorage.setItem('kf-plano-prefs', JSON.stringify({ estilo: e })), estilo);
    await pg.reload(); await pg.waitForTimeout(700);
    await pg.waitForFunction(() => !document.querySelector('body > canvas') && !/gota-/.test(document.getElementById('app').className), null, { timeout: 15000 });  // no Relevo, espera a gota da entrada
    await pg.evaluate(abre);
    const d = await instante(pg, id, .5), m = await ver(pg, id);
    quer(d[1] === 260 && (id === 'arv' || d[0] === 260), `tempos ${d}`);
    quer(m.op > .1 && m.op < .95, `no meio, opacidade ${m.op}`);
    quer(id === 'arv' || Math.abs(m.op - m.veu) < .02, `véu fora de compasso: ${m.op} e ${m.veu}`);
    quer(m.tela === 0, 'há canvas de gota na abertura');
    await anda(pg, id); await pg.waitForTimeout(450);
    const a = await ver(pg, id);
    quer(a.op === 1 && a.veu === 1 && !a.escondida, `não abriu: ${JSON.stringify(a)}`);
    quer(a.caixa === m.caixa && a.t === m.t && m.corte === 'none' && m.filtro === 'none', `a janela se mexeu: ${m.caixa} e ${a.caixa}`);
    // fechar e reabrir no meio do fade: fica aberta, sem o fechamento antigo escondê-la depois
    await pg.evaluate(fecha); await pg.waitForTimeout(80); await pg.evaluate(abre); await pg.waitForTimeout(700);
    const r = await ver(pg, id); quer(r.op === 1 && r.veu === 1 && !r.escondida, `reabrir no meio: ${JSON.stringify(r)}`);
    // fechar duas vezes seguidas
    await pg.evaluate(fecha); if (id !== 'arv') await pg.evaluate(fecha);
    await pg.waitForTimeout(500);
    const z = await ver(pg, id); quer(z.escondida && z.op === 0 && z.veu === 0, `não fechou: ${JSON.stringify(z)}`);
    // abrir duas vezes e fechar logo no começo do fade
    await pg.evaluate(abre); if (id !== 'arv') await pg.evaluate(abre);
    await pg.waitForTimeout(40); await pg.evaluate(fecha); await pg.waitForTimeout(500);
    const y = await ver(pg, id); quer(y.escondida && y.veu === 0, `fechar no meio travou: ${JSON.stringify(y)}`);
    // menos movimento: abre direto
    await pg.emulateMedia({ reducedMotion: 'reduce' }); await pg.evaluate(abre);
    const q = await ver(pg, id); quer(q.op === 1 && q.veu === 1, `menos movimento: ${q.op}`);
    if (erros.length) f.push(erros[0]);
  } catch (e) { f.push(e.message.split('\n')[0]); } finally { await cx.close(); }
  return f;
}
// ficha por cima da lista: fechar a ficha mantém o véu e a lista; "Perguntar à IA" na ficha troca de janela sem o véu piscar
async function empilhadas(b, porta) {
  const { cx, pg } = await pagina(b, porta), f = [];
  try {
    await pg.evaluate(() => { abrirQuadro('hoje'); abrirHist('777', 'Joana Prado'); }); await pg.waitForTimeout(450);
    await pg.mouse.click(4, 4); await pg.waitForTimeout(60);
    if ((await ver(pg, 'qd')).veu !== 1) f.push('o véu piscou ao fechar a ficha sobre a lista');
    await pg.waitForTimeout(400);
    const l = await ver(pg, 'qd'); if (l.escondida || l.veu !== 1 || !(await ver(pg, 'hist')).escondida) f.push('a lista não ficou');
    await pg.evaluate(() => { fecharQuadro(); abrirHist('777', 'Joana Prado'); }); await pg.waitForTimeout(450);
    await pg.evaluate(() => { fecharHist(); abrirIA({ n: 'Joana Prado', x: '' }); }); await pg.waitForTimeout(60);
    if ((await ver(pg, 'iaf')).veu !== 1) f.push('o véu piscou ao trocar a ficha pela IA');
    await pg.waitForTimeout(400); if (!(await ver(pg, 'hist')).escondida || (await ver(pg, 'iaf')).op !== 1) f.push('a troca não terminou');
  } finally { await cx.close(); }
  return f;
}
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const porta = srv.address().port;
  const b = await chromium.launch({ args: ['--no-sandbox'] }); let ruins = 0;
  const diz = (n, f) => { if (f.length) ruins++; console.log(f.length ? `FALHA ${n}: ${f.join('; ')}` : `ok ${n}`); };
  const fila = []; for (const e of ['classico', 'relevo']) for (const id of Object.keys(JANELAS)) fila.push([e, id, false]);
  fila.push(['relevo', 'qd', true], ['classico', 'qd', true]);
  while (fila.length) await Promise.all(fila.splice(0, 4).map(async ([e, id, pc]) => diz(`${id} (${e}${pc ? ', computador' : ''})`, await caso(b, porta, e, id, pc))));
  diz('janelas empilhadas', await empilhadas(b, porta));
  await b.close(); srv.close(); process.exit(ruins ? 1 : 0);
})();
