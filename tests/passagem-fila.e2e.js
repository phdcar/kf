// Passagem da fila às 17h30 (Carlos, 29/12): aviso e ordem só para a fila de leads (Renata e Isis); Deise e Carlos veem a lista de antes.
// Dados inventados; nada sai para a internet. Uso: node tests/passagem-fila.e2e.js [pasta das capturas]   (Playwright com Chromium)
const { chromium } = require('playwright');
const path = require('node:path'), fs = require('node:fs');
const { pagina, srv } = require('./abrir-kommo.e2e.js');
const CAPS = process.argv[2] || '/tmp/passagem-fila';
const bahia = (d, h, m = 0) => Date.UTC(2026, 11, d, h + 3, m);  // 2026-12-29 em Salvador (UTC-3)
const espera = (id, nome, desde, agora, dono, restaMin, aberta = true) => ({ id, nome, desde: new Date(desde).toISOString(), minutos: Math.round((agora - desde) / 6e4), horas: Math.floor((agora - desde) / 36e5), etapa: 'Interesse em agendar', dono, novo: false, situacao: aberta ? { janela: { aberta: true, restaMin }, horas: Math.floor((agora - desde) / 36e5) } : { janela: { aberta: false }, horas: Math.floor((agora - desde) / 36e5) }, tp: null });
// fila de leads (Renata e Isis): Urgente com 1 h de janela; Noite escreveu ontem às 20h (fora); Dentro escreveu às 9h45; Fechada com a janela de 24 h encerrada
// Deise (pacientes da casa): Deise dentro e Deise fora; Carlos vê tudo
const cenario = agora => ({
  aguardando: [
    espera('c1', 'Urgente Ana', bahia(29, 9, 30), agora, 'renata', 60),
    espera('c2', 'Noite Bia', bahia(28, 20), agora, 'renata', 600),
    espera('c3', 'Dentro Caio', bahia(29, 9, 45), agora, 'renata', 300),
    espera('c4', 'Fechada Dani', bahia(28, 19), agora, 'renata', 0, false),
    espera('d1', 'Deise Fora', bahia(28, 20), agora, 'deise', 600),
    espera('d2', 'Deise Dentro', bahia(29, 9, 50), agora, 'deise', 1000),
  ], semRetorno: [], semPasso: [], feitos: 0, em: new Date(agora).toISOString() });

const casos = [
  { nome: 'Renata, 10h', eu: 'renata', agora: bahia(29, 10), cabeca: 'Agora com a Renata; às 17h30 passa para a Isis.', ordem: ['Urgente Ana', 'Noite Bia', 'Dentro Caio', 'Fechada Dani'], fora: ['Noite Bia', 'Fechada Dani'] },
  { nome: 'Renata, 17h29', eu: 'renata', agora: bahia(29, 17, 29), cabeca: 'Agora com a Renata; às 17h30 passa para a Isis.', ordem: ['Urgente Ana', 'Noite Bia', 'Dentro Caio', 'Fechada Dani'], fora: ['Noite Bia', 'Fechada Dani'] },
  { nome: 'Isis, 17h30', eu: 'isis', agora: bahia(29, 17, 30), cabeca: 'Agora com a Isis; a Renata retoma amanhã às 9h.', ordem: ['Urgente Ana', 'Dentro Caio', 'Noite Bia', 'Fechada Dani'], fora: [] },
  { nome: 'Isis, 23h', eu: 'isis', agora: bahia(29, 23), cabeca: 'Agora com a Isis; a Renata retoma amanhã às 9h.', ordem: ['Urgente Ana', 'Dentro Caio', 'Noite Bia', 'Fechada Dani'], fora: [] },
  { nome: 'Isis, sábado 10h', eu: 'isis', agora: bahia(26, 10), cabeca: 'Agora com a Isis; a Renata retoma na segunda às 9h.', ordem: ['Urgente Ana', 'Dentro Caio', 'Noite Bia', 'Fechada Dani'], fora: [] },
  { nome: 'Renata, segunda 10h', eu: 'renata', agora: bahia(28, 10), cabeca: 'Agora com a Renata; às 17h30 passa para a Isis.', ordem: ['Urgente Ana', 'Noite Bia', 'Dentro Caio', 'Fechada Dani'], fora: ['Noite Bia', 'Fechada Dani'] },
  { nome: 'Deise, 10h', eu: 'deise', agora: bahia(29, 10), cabeca: null, ordem: ['Deise Fora', 'Deise Dentro'], fora: [] },
  { nome: 'Carlos, 10h', eu: 'carlos', agora: bahia(29, 10), cabeca: null, ordem: ['Urgente Ana', 'Dentro Caio', 'Noite Bia', 'Deise Fora', 'Deise Dentro', 'Fechada Dani'], fora: [] },
];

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
      return { cabeca: g.querySelector('p.d')?.textContent || '', quem: g.querySelector('.fila-quem')?.textContent || null, linhas };
    });
    if (!r) f.push('a espera não apareceu');
    else {
      if (c.cabeca && r.quem !== c.cabeca) f.push(`aviso da fila: "${r.quem}" e devia ser "${c.cabeca}"`);
      if (!c.cabeca && r.quem !== null) f.push(`aviso da fila apareceu sem ser da fila de leads: "${r.quem}"`);
      if (/\b\d+ há\b/.test(r.cabeca)) f.push(`concordância: "${r.cabeca.slice(0, 120)}"`);
      const ordem = r.linhas.map(l => l.nome);
      if (JSON.stringify(ordem) !== JSON.stringify(c.ordem)) f.push(`ordem: ${ordem.join(' > ')} (devia ser ${c.ordem.join(' > ')})`);
      const marcados = r.linhas.filter(l => l.ctx.includes('fora do horário')).map(l => l.nome);
      if (JSON.stringify(marcados) !== JSON.stringify(c.fora)) f.push(`marca "fora do horário" em: [${marcados.join(', ')}] (devia ser [${c.fora.join(', ')}])`);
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
  fs.mkdirSync(CAPS, { recursive: true });
  let ruins = 0;
  for (const c of casos) {
    const f = await caso(b, porta, c, 'classico', 'light', false, false);
    ruins += f.length;
    console.log(`${f.length ? '✗' : '✓'} ${c.nome} (390, Clássico, claro)${f.map(x => `\n    ${x}`).join('')}`);
  }
  // capturas: Renata de manhã, Isis à noite e Deise (que não pode mudar), nos dois desenhos e temas
  for (const [estilo, tema] of [['classico', 'light'], ['classico', 'dark'], ['relevo', 'light'], ['relevo', 'dark']])
    for (const c of [casos[0], casos[2], casos[4], casos[6], casos[7]]) ruins += (await caso(b, porta, c, estilo, tema, false, true)).length;  // + sábado da Isis e segunda da Renata
  for (const c of [casos[0], casos[2]]) ruins += (await caso(b, porta, c, 'relevo', 'light', true, true)).length;
  await b.close(); srv.close();
  console.log(ruins ? `\n${ruins} falha(s)` : `\ntodos passaram; capturas em ${CAPS}`);
  process.exit(ruins ? 1 : 0);
});
