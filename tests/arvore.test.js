// Caminho até a consulta: percorre todas as conversas possíveis e confere se a equipe repete ou contradiz o que já disse.
// Uso: node --test tests/
const { test } = require('node:test');
const assert = require('node:assert');
const { CAMPOS, INICIO, NOS, anda, reacoes, camposDe } = require('../arvore-textos.js');

global.window = {}; require('../objecoes.js');
// começos: a lista da tela e os passos abertos a partir de uma objeção
const inicios = [...INICIO.flatMap(g => g[1]), ...[...new Set(window.OBJECOES.map(o => o.arvore).filter(Boolean))].map(k => [NOS[k].f, k])];
const mensagens = Object.entries(NOS).flatMap(([k, n]) => [n.m, n.m2, n.m3].filter(Boolean).map(m => [k, m]));

// passeio por todos os caminhos de até 6 passos
function percorre(ver, fundo = 6) {
  const vai = tr => { ver(tr); if (tr.length < fundo) for (const [f, k] of reacoes(tr)) if (k !== 'inicio') vai(anda(tr, {}, k, f).tr); };
  for (const [f, k] of inicios) vai(anda([], {}, k, f).tr);
}

test('todo passo leva a um passo que existe e todos são alcançados', () => {
  const vistos = new Set();
  for (const [k, n] of Object.entries(NOS)) { assert.ok(n.r, `${k} sem o resumo do degrau`); for (const o of n.o) assert.ok(NOS[o[1]] || o[1] === 'inicio', `${k} -> ${o[1]}`); }
  percorre(tr => vistos.add(tr[tr.length - 1].k));
  assert.deepStrictEqual(Object.keys(NOS).filter(k => !vistos.has(k)), []);
});

test('cada mensagem tem no máximo uma pergunta, tamanho de WhatsApp e só termos permitidos', () => {
  for (const [k, m] of mensagens) {
    assert.ok((m.match(/\?/g) || []).length <= 1, `${k}: mais de uma pergunta`);
    assert.ok(m.length <= 330, `${k}: ${m.length} caracteres`);
    // 31/12 (Carlos): só quem perguntou recebe a condição (tcond), e só 8% à vista ou até 12x, nunca "sem juros"
    if (k === 'tcond') assert.ok(/8% de desconto à vista ou em até 12x no cartão/.test(m) && !/sem juros/i.test(m), 'tcond: condição diferente da regra');
    else assert.ok(!/desconto|parcel|12 ?x|8 ?%/i.test(m), `${k}: desconto ou parcela`);
    assert.ok(!/\btaxa\b|cr[ée]dito|promoç|—|\bquerida\b|bem-vinda|\bgarant/i.test(m), `${k}: termo proibido`);
    for (const c of camposDe(m)) assert.ok(CAMPOS[c], `${k}: campo ${c}`);
  }
});

test('a duração e o valor da consulta não são repetidos na mesma conversa', () => {
  percorre(tr => {
    const c = tr.map(p => p.k).join(' > ');
    assert.ok(tr.filter(p => /1h30/.test(p.m)).length <= 1, `1h30 repetido: ${c}`);
    assert.ok(tr.filter(p => p.k !== 'fecha' && /R\$/.test(p.m)).length <= 1, `valor repetido: ${c}`);
  });
});

test('horário escolhido não volta a ser oferecido', () => {
  percorre(tr => {
    const i = tr.map(p => p.k).lastIndexOf('fecha'), depois = tr.slice(i + 1);
    if (i < 0 || depois.some(p => ['outros', 'momento', 'semdata'].includes(p.k))) return;
    for (const p of depois) assert.ok(!/\{diaA\}/.test(p.m), tr.map(x => x.k).join(' > '));
  });
});

test('depois de 24 horas não há mensagem livre para copiar', () => {
  assert.ok(!NOS.modelo.m && !NOS.pausa.m);
  assert.ok(!NOS.modelo.o.some(o => o[1] === 'livre'));
});

test('a mesma mensagem só se repete quando a pergunta mudou de assunto', () => {
  const rep = new Map();
  percorre(tr => { const p = tr[tr.length - 1]; if (p.m && tr.slice(0, -1).some(x => x.m === p.m)) rep.set(p.k, (rep.get(p.k) || 0) + 1); }, 6);
  assert.deepStrictEqual([...rep.keys()].filter(k => !['outros', 'novos', 'procura', 'retorno', 'fecha', 'marcar'].includes(k)), []);
});

test('toda conversa tem saída: nenhum passo fica sem reação antes do fim', () => {
  let n = 0;
  percorre(tr => { n++; const k = tr[tr.length - 1].k; assert.ok(reacoes(tr).length || ['confirmado', 'recusa', 'analise'].includes(k), tr.map(x => x.k).join(' > ')); });
  assert.ok(n > 10000, `só ${n} conversas percorridas`);
});

test('pedido de devolução: a mensagem não promete nem nega', () => {
  assert.ok(!/devolv|reembols/i.test(NOS.devolve.m));
  assert.ok(!NOS.analise.m);
});

test('nos caminhos do tratamento, do medo e das dúvidas, o valor da consulta vem antes da escolha do horário', () => {
  const antigos = ['valor', 'valorq', 'caro', 'gratis', 'outra', 'abate', 'senao', 'antecipado', 'pensar', 'falar', 'momento', 'silencio', 'marcar', 'recusa', 'devolve', 'lembrete', 'qualcaro', 'desistir'];
  let n = 0;
  percorre(tr => {
    if (antigos.includes(tr[0].k) || tr[tr.length - 1].k !== 'fecha') return;
    n++; assert.ok(tr.slice(0, -1).some(p => /R\$/.test(p.m)), tr.map(p => p.k).join(' > '));
  });
  assert.ok(n > 100, `só ${n}`);
});

test('dúvida clínica nunca é respondida pela equipe', () => {
  for (const k of ['dor', 'roxo', 'saude', 'evento', 'rotina', 'clinica', 'antes']) assert.ok(!/anestesia|não dói|\d+ (dias|meses|horas)|pode fazer|é normal/i.test(NOS[k].m), k);
});

test('a mesma pergunta não volta logo em seguida, nem com outra explicação', () => {
  const livres = ['outros', 'novos', 'procura', 'retorno', 'fecha', 'marcar', 'silhora'];
  const rep = new Set();
  percorre(tr => {
    const p = tr[tr.length - 1], q = p.m.match(/[^.!?:]*\?$/)?.[0].trim();
    if (!q || /hor[aá]rio|\bQual (fica|combina|você prefere|dos dois)|confirmar \{dia\}/.test(q) || livres.includes(p.k)) return;
    if (tr.slice(0, -1).some(x => x.m.endsWith(q))) rep.add(`${p.k}: ${q}`);
  });
  assert.deepStrictEqual([...rep], []);
});

test('abatimento: resposta direta, com as duas situações, a um toque de onde se fala do valor', () => {
  assert.match(NOS.abate.m, /sim: .*fizer ou fechar o procedimento no dia da consulta.*abatido.*decidir com calma/);
  for (const g of ['Valor da consulta', 'Valor do tratamento']) assert.ok(INICIO.find(x => x[0] === g)[1].some(i => i[1] === 'abate'), g);
  for (const [k, n] of Object.entries(NOS)) for (const m of [n.m, n.m2, n.m3]) assert.ok(!/consulta é separada/i.test(m || ''), k);
});

test('valor do tratamento: sem número, sem média e sem campo para preencher um', () => {
  for (const [k, n] of Object.entries(NOS)) for (const m of [n.m, n.m2, n.m3]) {
    assert.ok(!/R\$ (?!300)|\bmil\b|em média|\{(de|ate)\}/i.test(m || ''), k);
  }
});
