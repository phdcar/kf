// @ts-nocheck
// Planejador de Conteúdo KF: posts, comentários, equipe e resumo diário (01/01/2027).
// POST JSON { chave, acao, ... }. A chave é a do link pessoal (?k=...); o banco guarda só o hash dela.
// Só usa as tabelas plan_*. Publicar com Verify JWT desligado: a função confere a chave.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import webpush from 'npm:web-push@3.6.7';

const env = k => Deno.env.get(k) || '';
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const certo = r => { if (r.error) throw new Error(r.error.message); return r.data; };
const txt = (x, n) => String(x ?? '').slice(0, n);
const ID = /^[a-z0-9-]{3,60}$/i;
const hash = async x => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x)))].map(b => b.toString(16).padStart(2, '0')).join('');
const chaveNova = () => [...crypto.getRandomValues(new Uint8Array(20))].map(b => b.toString(16).padStart(2, '0')).join('');
const agora = () => new Date().toISOString();

const APROVADO = 'Aprovado por Kamila', ESPERA = 'Aguardando aprovação de Kamila';
const ETAPAS = ['ideias', 'producao', 'prontos'];
const CAMPOS = { titulo: 140, frase: 300, formato: 30, tipo: 60, capa: 300, legenda: 4000, referencia: 600, funil: 20, objetivo: 80, intencao: 80, metrica: 80, status: 60, resp: 40, quando: 16, ambiente: 20 };
function limpa(d) {
  const o = {};
  for (const [k, n] of Object.entries(CAMPOS)) o[k] = txt(d?.[k], n);
  if (o.referencia && !/^https:\/\//i.test(o.referencia)) o.referencia = '';
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(o.quando)) o.quando = '';
  o.etapa = ETAPAS.includes(d?.etapa) ? d.etapa : 'ideias';
  o.pos = Number.isFinite(Number(d?.pos)) ? Number(d.pos) : 0;
  o.criado = Number(d?.criado) || Date.now();
  o.passos = (Array.isArray(d?.passos) ? d.passos : []).slice(0, 40).map(x => txt(x, 1500)).filter(Boolean);
  o.refs = (Array.isArray(d?.refs) ? d.refs : []).slice(0, 20).map(r => ({ r: txt(r?.r, 60), u: txt(r?.u, 600) })).filter(r => /^https:\/\//i.test(r.u));
  o.extra = Object.fromEntries(Object.entries(d?.extra && typeof d.extra === 'object' ? d.extra : {}).filter(([k, v]) => /^x[a-z0-9]{4,14}$/.test(k) && v).slice(0, 30).map(([k, v]) => [k, txt(v, 2000)])); // campos criados pela equipe
  return o;
}
// nomes dos botões da tela de edição: v é o valor guardado no post e nunca muda; n é o nome na tela; x marca removido
const FIXOS = { formato: ['Reels'], tipo: [], funil: ['Topo', 'Meio', 'Fundo'], status: [ESPERA, APROVADO] };
// liga.etapas: objetivos da etapa, intenções de cada objetivo e métricas; liga.nomes: nomes trocados na tela
function limpaLiga(l) {
  const vs = x => Array.isArray(x) && x.length <= 40 ? x.map(y => txt(y, 60).trim()) : null, unico = x => x && x.every(Boolean) && new Set(x).size === x.length;
  const o = { nomes: {}, etapas: {} };
  for (const g of ['objetivo', 'intencao', 'metrica']) {
    const e = Object.entries(l?.nomes?.[g] || {}); if (e.length > 200) return null;
    o.nomes[g] = Object.fromEntries(e.map(([v, n]) => [txt(v, 60), txt(n, 32).trim()]).filter(x => x[0] && x[1]));
  }
  for (const k of ['Topo', 'Meio', 'Fundo']) {
    const e = l?.etapas?.[k], m = vs(e?.m), os = vs(Array.isArray(e?.o) ? e.o.map(x => x?.v) : null);
    if (!unico(m) || !unico(os)) return null;
    const is = e.o.map(x => vs(x.i)); if (!is.every(unico)) return null;
    o.etapas[k] = { o: os.map((v, i) => ({ v, i: is[i] })), m };
  }
  return o;
}
// textos: nomes dos campos, textos das caixas e dos botões, campos tirados e campos criados
function limpaTextos(t) {
  const mapa = (o, n) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k]) => /^[a-z0-9]{2,16}$/.test(k)).slice(0, 60).map(([k, v]) => [k, txt(v, n).trim()]));
  const cheio = o => Object.fromEntries(Object.entries(o).filter(x => x[1]));
  return {
    rotulos: cheio(mapa(t.rotulos, 40)), caixas: mapa(t.caixas, 80), botoes: cheio(mapa(t.botoes, 32)),
    fora: [...new Set((Array.isArray(t.fora) ? t.fora : []).map(x => txt(x, 16)))].filter(x => x && !['titulo', 'funil', 'status'].includes(x)).slice(0, 40),
    novos: (Array.isArray(t.novos) ? t.novos : []).filter(x => /^x[a-z0-9]{4,14}$/.test(x?.id || '')).slice(0, 20).map(x => ({ id: x.id, n: txt(x.n, 40).trim() || 'Novo campo' })),
  };
}
function limpaOpcoes(d, antes) {
  const o = {};
  for (const [g, fixos] of Object.entries(FIXOS)) {
    const l = d?.[g]; if (!Array.isArray(l) || l.length > 60) return null;
    o[g] = l.map(x => ({ v: txt(x?.v, CAMPOS[g]).trim(), n: txt(x?.n, 32).trim(), ...(x?.x ? { x: true } : {}) }));
    const nomes = o[g].filter(x => !x.x).map(x => x.n.toLowerCase());
    if (o[g].some(x => !x.v || !x.n) || new Set(o[g].map(x => x.v.toLowerCase())).size !== l.length || new Set(nomes).size !== nomes.length) return null;
    if (fixos.some(f => !o[g].some(x => x.v === f && !x.x))) return null;
  }
  if (o.funil.length !== 3) return null; // as três etapas podem mudar de nome, mas não sair: as listas ligadas dependem delas
  const liga = d?.liga ? limpaLiga(d.liga) : antes?.liga; // página antiga não manda as ligações: fica o que já havia
  if (d?.liga && !liga) return null;
  if (liga) o.liga = liga;
  const textos = d?.textos ? limpaTextos(d.textos) : antes?.textos;
  if (textos) o.textos = textos;
  return o;
}
async function versao() {
  const [p, c, e] = await Promise.all([
    db.from('plan_posts').select('mudou_em').order('mudou_em', { ascending: false }).limit(1),
    db.from('plan_comentarios').select('mudou_em').order('mudou_em', { ascending: false }).limit(1),
    db.from('plan_extras').select('mudou_em').eq('id', 'opcoes').limit(1),
  ]);
  return (certo(p)[0]?.mudou_em || '') + '|' + (certo(c)[0]?.mudou_em || '') + '|' + (certo(e)[0]?.mudou_em || '');
}
async function vapid() {
  const s = certo(await db.from('plan_extras').select('dados').eq('id', 'vapid').maybeSingle());
  if (s) return s.dados;
  const k = webpush.generateVAPIDKeys(), d = { pub: k.publicKey, priv: k.privateKey };
  const r = await db.from('plan_extras').insert({ id: 'vapid', dados: d });
  return r.error ? certo(await db.from('plan_extras').select('dados').eq('id', 'vapid').single()).dados : d;
}
async function avisar(pessoas, aviso) {
  const subs = pessoas.length ? certo(await db.from('plan_push').select('endpoint,sub').in('pessoa', pessoas)) : [];
  if (!subs.length) return { aparelhos: 0, enviados: 0 };
  const v = await vapid(); webpush.setVapidDetails('https://phdcar.github.io/kf/planejador/', v.pub, v.priv);
  let enviados = 0;
  for (const s of subs) {
    try { await webpush.sendNotification(s.sub, JSON.stringify(aviso), { TTL: 43200 }); enviados++; }
    catch (e) { if (e?.statusCode === 404 || e?.statusCode === 410) await db.from('plan_push').delete().eq('endpoint', s.endpoint); else console.error('push', e?.statusCode || String(e)); }
  }
  return { aparelhos: subs.length, enviados };
}
async function resumo() {
  const ps = certo(await db.from('plan_posts').select('dados').is('apagado_em', null)).map(p => p.dados).filter(p => p.status === ESPERA);
  const quem = certo(await db.from('plan_pessoas').select('id').eq('papel', 'dra').eq('ativo', true)).map(p => p.id);
  let r = { aparelhos: 0, enviados: 0 };
  if (ps.length) r = await avisar(quem, { titulo: ps.length === 1 ? '1 post para aprovar' : ps.length + ' posts para aprovar', corpo: ps.slice(0, 4).map(p => p.titulo || 'Sem título').join('\n') + (ps.length > 4 ? '\ne mais ' + (ps.length - 4) : ''), url: './#aprovar', tag: 'plan-resumo' });
  const reg = { em: agora(), esperando: ps.length, ...r };
  certo(await db.from('plan_extras').upsert({ id: 'resumo', dados: reg, mudou_em: agora() }));
  return reg;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ erro: 'Método não aceito.' }, 405);
  try {
    const q = await req.json().catch(() => ({}));
    if (q.acao === 'resumo') {
      const s = certo(await db.from('plan_extras').select('dados').eq('id', 'segredos').single()).dados;
      if (!q.segredo || q.segredo !== s.resumo) return json({ erro: 'Não autorizado.' }, 403);
      return json(await resumo());
    }
    if (q.acao === 'importar') { // entrada de uso único: a senha some do banco no primeiro uso
      const s = certo(await db.from('plan_extras').select('dados').eq('id', 'importar').maybeSingle());
      if (!s || !q.senha || (await hash(txt(q.senha, 100))) !== s.dados.hash) return json({ erro: 'Não autorizado.' }, 403);
      const corpo = JSON.stringify(q.dados || {}); if (corpo.length > 900000) return json({ erro: 'grande' }, 413);
      certo(await db.from('plan_extras').delete().eq('id', 'importar'));
      certo(await db.from('plan_extras').upsert({ id: 'stint', dados: q.dados, mudou_em: agora() }));
      return json({ ok: true, tamanho: corpo.length });
    }

    const chave = txt(q.chave, 80);
    const eu = chave.length >= 20 ? certo(await db.from('plan_pessoas').select('id,nome,papel,visto_em').eq('chave_hash', await hash(chave)).eq('ativo', true).maybeSingle()) : null;
    if (!eu) { await new Promise(r => setTimeout(r, 400)); return json({ erro: 'Este link não vale mais. Peça um novo ao Carlos.', cod: 'link' }, 403); }
    const G = eu.papel === 'gestor';

    if (q.acao === 'abrir') {
      const v = await versao();
      if (q.v === v) return json({ igual: true });
      if (!eu.visto_em || Date.now() - new Date(eu.visto_em) > 3e5) await db.from('plan_pessoas').update({ visto_em: agora() }).eq('id', eu.id);
      const [p, c, e] = await Promise.all([
        db.from('plan_posts').select('id,dados').is('apagado_em', null).limit(1000),
        db.from('plan_comentarios').select('id,post,autor,pessoa,texto,criado_em').is('apagado_em', null).order('criado_em').limit(5000),
        db.from('plan_extras').select('dados').eq('id', 'opcoes').maybeSingle(),
      ]);
      return json({ v, eu: { nome: eu.nome, papel: eu.papel }, opcoes: certo(e)?.dados || null, posts: certo(p).map(x => [x.id, x.dados]), coms: certo(c).map(x => [x.id, { post: x.post, autor: x.autor, meu: G || x.pessoa === eu.id, texto: x.texto, em: +new Date(x.criado_em) }]) });
    }
    if (q.acao === 'opcoes') {
      if (!G && eu.papel !== 'dra') return json({ erro: 'Só a Dra. Kamila e o gestor mudam os botões.' }, 403);
      const d = limpaOpcoes(q.dados, certo(await db.from('plan_extras').select('dados').eq('id', 'opcoes').maybeSingle())?.dados); if (!d) return json({ erro: 'Confira os nomes dos botões.' }, 400);
      certo(await db.from('plan_extras').upsert({ id: 'opcoes', dados: d, mudou_em: agora() }));
      return json({ ok: true });
    }
    if (q.acao === 'cockpit') return json({ cockpit: certo(await db.from('plan_extras').select('dados').eq('id', 'cockpit').maybeSingle())?.dados || null });

    if (q.acao === 'gravar') {
      if (!ID.test(q.id || '')) return json({ erro: 'Post inválido.' }, 400);
      const d = limpa(q.dados), a = certo(await db.from('plan_posts').select('dados').eq('id', q.id).maybeSingle());
      // só a Dra. Kamila (ou o gestor) aprova; quem edita um post já aprovado não perde a aprovação
      if (d.status === APROVADO && a?.dados?.status !== APROVADO && !G && eu.papel !== 'dra') return json({ erro: 'Só a Dra. Kamila aprova. Marque "Aguardando aprovação".', cod: 'aprovar' }, 403);
      certo(await db.from('plan_posts').upsert({ id: q.id, dados: d, apagado_em: null, por: eu.nome, mudou_em: agora() }));
      return json({ ok: true });
    }
    if (q.acao === 'apagar') { certo(await db.from('plan_posts').update({ apagado_em: agora(), por: eu.nome, mudou_em: agora() }).eq('id', txt(q.id, 60))); return json({ ok: true }); }
    if (q.acao === 'comentar') {
      const texto = txt(q.texto, 500).trim(); if (!texto || !ID.test(q.id || '')) return json({ erro: 'Escreva o comentário.' }, 400);
      certo(await db.from('plan_comentarios').insert({ id: q.id, post: txt(q.post, 60), pessoa: eu.id, autor: eu.nome, texto }));
      return json({ ok: true });
    }
    if (q.acao === 'comentario_apagar') {
      let u = db.from('plan_comentarios').update({ apagado_em: agora(), mudou_em: agora() }).eq('id', txt(q.id, 60)); if (!G) u = u.eq('pessoa', eu.id);
      certo(await u); return json({ ok: true });
    }
    if (q.acao === 'vapid') return json({ pub: (await vapid()).pub });
    if (q.acao === 'push_ligar') {
      const s = q.sub; if (!/^https:\/\//.test(s?.endpoint || '') || !s?.keys?.p256dh || !s?.keys?.auth) return json({ erro: 'Aviso inválido.' }, 400);
      certo(await db.from('plan_push').upsert({ endpoint: txt(s.endpoint, 1000), sub: { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } }, pessoa: eu.id }));
      return json(await avisar([eu.id], { titulo: 'Avisos ligados', corpo: 'Este aparelho vai receber os avisos do Planejador.', url: './', tag: 'plan-teste' }));
    }

    if (!G) return json({ erro: 'Só o gestor muda a equipe.' }, 403);
    if (q.acao === 'equipe') {
      const [p, s, r] = await Promise.all([db.from('plan_pessoas').select('id,nome,email,papel,ativo,visto_em').order('criado_em'), db.from('plan_push').select('pessoa'), db.from('plan_extras').select('dados').eq('id', 'resumo').maybeSingle()]);
      const av = certo(s).map(x => x.pessoa);
      return json({ pessoas: certo(p).map(x => ({ ...x, avisos: av.filter(y => y === x.id).length, eu: x.id === eu.id })), resumo: certo(r)?.dados || null });
    }
    if (q.acao === 'pessoa_criar') {
      const nome = txt(q.nome, 40).trim(), email = txt(q.email, 120).trim().toLowerCase(), papel = q.papel === 'dra' ? 'dra' : 'equipe';
      if (!nome) return json({ erro: 'Escreva o nome.' }, 400);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ erro: 'Confira o e-mail.' }, 400);
      const c = chaveNova(), r = await db.from('plan_pessoas').insert({ id: crypto.randomUUID(), nome, email: email || null, papel, chave_hash: await hash(c) });
      if (r.error) { if (r.error.code === '23505') return json({ erro: 'Já existe alguém com esse nome.' }, 409); throw new Error(r.error.message); }
      return json({ ok: true, chave: c });
    }
    const alvo = certo(await db.from('plan_pessoas').select('id,papel').eq('id', txt(q.pessoa, 60)).maybeSingle());
    if (!alvo) return json({ erro: 'Pessoa não encontrada.' }, 404);
    if (q.acao === 'pessoa_email') {
      const email = txt(q.email, 120).trim().toLowerCase(); if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ erro: 'Confira o e-mail.' }, 400);
      certo(await db.from('plan_pessoas').update({ email: email || null }).eq('id', alvo.id)); return json({ ok: true });
    }
    if (alvo.papel === 'gestor') return json({ erro: 'O acesso do gestor não muda por aqui.' }, 400);
    if (q.acao === 'pessoa_link') { const c = chaveNova(); certo(await db.from('plan_pessoas').update({ chave_hash: await hash(c), ativo: true }).eq('id', alvo.id)); return json({ ok: true, chave: c }); }
    if (q.acao === 'pessoa_ativar') { certo(await db.from('plan_pessoas').update({ ativo: !!q.ativo }).eq('id', alvo.id)); return json({ ok: true }); }
    return json({ erro: 'Ação desconhecida.' }, 400);
  } catch (e) {
    console.error('kf-planejador', String(e?.message || e));
    return json({ erro: 'Não consegui concluir agora. Tente de novo.' }, 500);
  }
});
