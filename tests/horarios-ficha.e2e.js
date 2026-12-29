// Horários possíveis na ficha (29/12): o bloco só aparece com a resposta da IA dizendo que a pessoa quer agendar,
// com a pessoa na espera, janela de 24 h aberta e sem consulta futura no Faccia. Dados fictícios.
// Rodar: node tests/horarios-ficha.e2e.js [pasta-de-capturas]
const { chromium } = require('playwright');
const path = require('node:path'), fs = require('node:fs');
const { pagina, srv } = require('./abrir-kommo.e2e.js');
const CAPS = process.argv[2] || null;
const agora = Date.now();
const diaBahia = n => new Date(agora - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const hoje = diaBahia(0);
const espera = (id, nome, aberta, restaMin = 300) => ({ id, nome, talk: 'conversa-' + id, desde: new Date(agora - 3600e3).toISOString(), minutos: 60, horas: 1, etapa: 'Interesse em agendar', dono: 'renata', novo: false,
  situacao: aberta ? { janela: { aberta: true, restaMin }, horas: 1 } : { janela: { aberta: false }, horas: 1 }, tp: null });
const SINAIS = () => ({ aguardando: [espera('c1', 'Urgente Ana', true), espera('c4', 'Fechada Dani', false)], semRetorno: [], semPasso: [], feitos: 0, em: new Date(agora).toISOString() });
const HORARIOS = { estado: 'possiveis', itens: [{ dia: diaBahia(2), h: '09:00' }, { dia: diaBahia(4), h: '14:30' }] };
const IA = (pode) => ({ r: Object.assign({ conduta: 'Retomar.', abordagens: [{ nome: 'Retomar', base: 'pergunta', mensagem: 'Oi, Ana. Posso te mostrar um horário?' }, { nome: 'Dúvida', base: 'curta', mensagem: 'Oi, Ana. Qual dia fica melhor?' }, { nome: 'Passo', base: 'convite', mensagem: 'Oi, Ana. Quer que eu reserve um horário?' }], recomendada: 0 }, pode === undefined ? {} : { pode_horario: pode }), lido: { trecho: 'Oi, tem horário essa semana?', n: 1 } });
// casos: nome na espera, resposta da IA, agenda do Faccia, o que se espera
const casos = [
  { nome: 'quer agendar, janela aberta, sem consulta', alvo: 'Urgente Ana', ia: IA(true), agenda: [], deve: true },
  { nome: 'pedido de curso (IA: não)', alvo: 'Urgente Ana', ia: IA(false), agenda: [], deve: false },
  { nome: 'preço sem interesse em marcar (IA: não)', alvo: 'Urgente Ana', ia: IA(false), agenda: [], deve: false },
  { nome: 'resposta antiga, sem o campo', alvo: 'Urgente Ana', ia: IA(undefined), agenda: [], deve: false },
  { nome: 'janela de 24 h fechada', alvo: 'Fechada Dani', ia: IA(true), agenda: [], deve: false },
  { nome: 'já tem consulta futura no Faccia', alvo: 'Urgente Ana', ia: IA(true), agenda: [{ p: 'Urgente Ana', dia: hoje, h: '23:00', fim: '', st: 'marcada', tipo: 'Consulta' }], deve: false },
];
let bloqueados = 0, lastBloq = false;
async function caso(b, porta, c, estilo, tema, computador, foto) {
  lastBloq = false;
  globalThis.KF_SINAIS = SINAIS();
  globalThis.KF_IA = c.ia;
  globalThis.KF_FONTES = { agenda: { hoje, itens: c.agenda }, pendencias: { itens: [] }, sinais: { aguardando: [], semRetorno: [], semPasso: [] }, horarios: HORARIOS, base: null };
  const { cx, pg, erros } = await pagina(b, porta, { eu: 'renata', computador });
  const f = [];
  try {
    await pg.evaluate(p => localStorage.setItem('kf-plano-prefs', p), JSON.stringify({ estilo, tema }));
    await pg.reload(); await pg.waitForTimeout(900);
    await pg.evaluate(() => abrirQuadro('esp')); await pg.waitForTimeout(500);
    const achou = await pg.evaluate(nome => { const el = [...document.querySelectorAll('[data-hist][data-esp]')].find(x => (x.dataset.hn || '') === nome); if (!el) return false; el.click(); return true; }, c.alvo);
    if (!achou) { bloqueados++; lastBloq = true; return []; }  // sem a lista de Esperando neste ramo, o caso não é conferido
    await pg.waitForTimeout(1800);
    const leu = await pg.evaluate(() => document.body.innerText.includes('Posso te mostrar um horário?'));
    if (c.alvo.startsWith('Urgente') && !leu) f.push('a resposta da IA não apareceu: o caso não prova nada');
    const tem = await pg.$$eval('.hor', els => els.length);
    if ((tem > 0) !== c.deve) f.push(`bloco ${tem ? 'apareceu' : 'não apareceu'}, devia ${c.deve ? 'aparecer' : 'não aparecer'}`);
    if (c.deve && !(await pg.$eval('.hor', el => el.textContent)).includes('Confirme no Faccia')) f.push('falta o aviso "Confirme no Faccia"');
    if (foto && CAPS) {
      fs.mkdirSync(CAPS, { recursive: true });
      const nome = `${c.alvo.replace(/\s+/g, '-').toLowerCase()}-${estilo}-${tema}-${computador ? '1280' : '390'}.png`;
      if (tem) await pg.$eval('.hor', el => el.scrollIntoView({ block: 'center' }));
      await pg.waitForTimeout(400);
      await pg.screenshot({ path: path.join(CAPS, nome) });
    }
    if (erros.length) f.push(`erro na página: ${erros[0]}`);
  } catch (e) { f.push(`falhou: ${e.message.split('\n')[0]}`); } finally { await cx.close(); }
  return f;
}
srv.listen(0, async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'] }), porta = srv.address().port;
  let ruins = 0;
  for (const c of casos) {
    const f = await caso(b, porta, c, 'classico', 'light', false, false);
    ruins += f.length;
    console.log(`${lastBloq ? '○ sem conferir' : f.length ? '✗' : '✓'} ${c.nome}${f.map(x => `\n    ${x}`).join('')}`);
  }
  if (CAPS) for (const [estilo, tema] of [['classico', 'light'], ['classico', 'dark'], ['relevo', 'light'], ['relevo', 'dark']]) ruins += (await caso(b, porta, casos[0], estilo, tema, false, true)).length;
  if (CAPS) for (const [estilo, tema] of [['relevo', 'light'], ['classico', 'dark']]) ruins += (await caso(b, porta, casos[0], estilo, tema, true, true)).length;
  await b.close(); srv.close();
  if (bloqueados) console.log(`\n${bloqueados} caso(s) sem acesso à lista de Esperando: nada foi conferido nesses casos`);
  console.log(ruins ? `\n${ruins} falha(s)` : (bloqueados ? '\nsem falhas, mas incompleto' : '\ntodos passaram'));
  process.exit(ruins ? 1 : (bloqueados ? 2 : 0));
});
