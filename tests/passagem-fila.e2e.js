// Passagem da fila às 17h30 (Carlos, 29/12): texto de quem tem a fila agora, e quem escreveu fora do horário da Renata no topo de manhã.
// Dados inventados; nada sai para a internet. Uso: node tests/passagem-fila.e2e.js [pasta das capturas]   (Playwright com Chromium)
const { chromium } = require('playwright');
const path = require('node:path');
const { pagina, srv } = require('./abrir-kommo.e2e.js');
const CAPS = process.argv[2] || '/tmp/passagem-fila';
const bahia = (d, h, m = 0) => Date.UTC(2026, 11, d, h + 3, m);  // 2026-12-29 em Salvador (UTC-3)
const espera = (id, nome, desde, agora, restaMin, dono = 'renata') => ({ id, nome, desde: new Date(desde).toISOString(), minutos: Math.round((agora - desde) / 6e4), horas: Math.floor((agora - desde) / 36e5), etapa: 'Interesse em agendar', dono, novo: false, situacao: { janela: { aberta: true, restaMin }, horas: Math.floor((agora - desde) / 36e5) }, tp: null });
// cenário: Marta escreveu ontem às 19h40 (fora do horário da Renata); Joana escreveu hoje às 9h30
const cenario = agora => ({ aguardando: [espera('c1', 'Marta Souza', bahia(28, 19, 40), agora, 540), espera('c2', 'Joana Prado', bahia(29, 9, 30), agora, 1410)], semRetorno: [], semPasso: [], feitos: 0, em: new Date(agora).toISOString() });

const casos = [
  { nome: 'Renata, 10h', eu: 'renata', agora: bahia(29, 10), texto: 'Agora com a Renata; às 17h30 passa para a Isis.', topo: 'Marta Souza', foraNoTopo: true },
  { nome: 'Renata, 17h29', eu: 'renata', agora: bahia(29, 17, 29), texto: 'Agora com a Renata; às 17h30 passa para a Isis.', topo: 'Marta Souza', foraNoTopo: true },
  { nome: 'Isis, 17h30', eu: 'isis', agora: bahia(29, 17, 30), texto: 'Agora com a Isis; a Renata retoma às 9h.', topo: 'Marta Souza', foraNoTopo: false },
  { nome: 'Isis, 23h', eu: 'isis', agora: bahia(29, 23), texto: 'Agora com a Isis; a Renata retoma às 9h.', topo: 'Marta Souza', foraNoTopo: false },
  { nome: 'Renata, virada, 8h59', eu: 'renata', agora: bahia(30, 8, 59), texto: 'Agora com a Isis; a Renata retoma às 9h.', topo: 'Marta Souza', foraNoTopo: false },
];
const tarjas = [['classico', 'light'], ['classico', 'dark'], ['relevo', 'light'], ['relevo', 'dark']];

async function caso(b, porta, c, estilo, tema, computador, prints) {
  globalThis.KF_SINAIS = cenario(c.agora);  // a leitura da fila (fontes) sai deste cenário
  const { cx, pg, erros } = await pagina(b, porta, { eu: c.eu, agora: c.agora, computador });
  const f = [];
  try {
    await pg.evaluate(p => localStorage.setItem('kf-plano-prefs', p), JSON.stringify({ estilo, tema }));
    await pg.reload(); await pg.waitForTimeout(900);
    await pg.evaluate(() => abrirQuadro('esp'));
    await pg.waitForTimeout(500);
    const r = await pg.evaluate(() => {
      const g = document.getElementById('g-responder');
      if (!g) return null;
      const linhas = [...g.querySelectorAll('.pz')].map(l => ({ nome: l.querySelector('.pz-n span')?.textContent || '', ctx: l.querySelector('.ctx')?.textContent || '' }));
      return { texto: g.querySelector('.fila-quem')?.textContent || '', cabeca: g.querySelector('p.d')?.textContent || '', linhas };
    });
    if (!r) f.push('a espera não apareceu');
    else {
      if (!r.texto.includes(c.texto)) f.push(`texto da fila: "${c.texto}" não está em "${r.texto.slice(-120)}"`);
      if (/\b\d+ há\b/.test(r.cabeca)) f.push(`concordância: "${r.cabeca.slice(0, 120)}"`);
      if (r.linhas[0]?.nome !== c.topo) f.push(`topo é "${r.linhas[0]?.nome}", e devia ser "${c.topo}"`);
      const marta = r.linhas.find(l => l.nome === 'Marta Souza');
      const fora = !!marta && marta.ctx.includes('fora do horário');
      if (fora !== c.foraNoTopo) f.push(`marca "fora do horário" na Marta: ${fora}, e devia ser ${c.foraNoTopo}`);
      const joana = r.linhas.find(l => l.nome === 'Joana Prado');
      if (joana && joana.ctx.includes('fora do horário')) f.push('Joana foi marcada como fora do horário');
    }
    if (prints) {
      await pg.evaluate(() => document.getElementById('g-responder')?.scrollIntoView({ block: 'start' }));
      await pg.waitForTimeout(1500);  // a folha termina de abrir (o mercúrio das janelas leva ~1 s)
      const nome = `${c.nome.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${estilo}-${tema}-${computador ? 'computador' : '390'}.png`;
      await pg.screenshot({ path: path.join(CAPS, nome) });
    }
    if (erros.length) f.push(`erro na página: ${erros[0]}`);
  } catch (e) { f.push(`falhou: ${e.message.split('\n')[0]}`); } finally { await cx.close(); }
  return f;
}

srv.listen(0, async () => {
  const b = await chromium.launch(), porta = srv.address().port;
  require('node:fs').mkdirSync(CAPS, { recursive: true });
  let ruins = 0;
  for (const c of casos) {
    const f = await caso(b, porta, c, 'classico', 'light', false, false);
    ruins += f.length;
    console.log(`${f.length ? '✗' : '✓'} ${c.nome} (390, Clássico, claro)${f.map(x => `\n    ${x}`).join('')}`);
  }
  // capturas: a Renata de manhã e a Isis à noite, em 390 e no computador, nos dois desenhos e nos dois temas
  for (const [estilo, tema] of tarjas) for (const c of [casos[0], casos[2]]) ruins += (await caso(b, porta, c, estilo, tema, false, true)).length;
  for (const c of [casos[0], casos[2]]) ruins += (await caso(b, porta, c, 'relevo', 'light', true, true)).length;
  await b.close(); srv.close();
  console.log(ruins ? `\n${ruins} falha(s)` : '\ntodos passaram; capturas em ' + CAPS);
  process.exit(ruins ? 1 : 0);
});
