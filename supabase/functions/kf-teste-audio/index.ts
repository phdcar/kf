// TEMPORÁRIA (28/12, pedido do Carlos via coordenador): mede como o Kommo entrega os áudios das pacientes.
// Só GET. Não salva nada, não envia áudio a ninguém e não devolve conteúdo de conversa, nome, telefone nem link completo.
// Acesso: código de uso único no cabeçalho x-teste; a função compara o SHA-256 com HASH_TESTE. Com 'TROCAR', recusa tudo.
// Fixo: conversa 4370 e 7 dias. Remover depois do teste.

const env = (k: string) => Deno.env.get(k) || '';
const URL_DB = env('SUPABASE_URL');
const SRK = env('SUPABASE_SERVICE_ROLE_KEY');
const KOMMO = 'https://kfclnc979.kommo.com';
const HASH_TESTE = 'TROCAR';   // preenchido pelo coordenador ao publicar (SHA-256 do código de uso único)
const TALK_TESTE = 4370;        // conversa com duas mensagens de voz de paciente (2/12)
const DIAS_TESTE = 7;
const PAUSA_MS = 350;           // no máximo ~3 chamadas por segundo ao Kommo
const LIMITE_TALKS = 80;
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-teste', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (x: unknown, s = 200) => new Response(JSON.stringify(x), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
const pausa = () => new Promise(r => setTimeout(r, PAUSA_MS));

async function sha256Hex(texto: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

async function kommo(path: string) {
  const tk = env('KOMMO_TOKEN').trim().replace(/^bearer\s+/i, '').replace(/^["']|["']$/g, '');
  if (!tk) throw new Error('sem KOMMO_TOKEN');
  await pausa();
  const r = await fetch(KOMMO + path, { headers: { Authorization: `Bearer ${tk}`, Accept: 'application/json' } });
  if (r.status === 204) return null;
  if (!r.ok) throw new Error(`Kommo ${path.split('?')[0]}: ${r.status}`);
  return r.json();
}

// domínio do Kommo de verdade: https e kommo.com ou *.kommo.com (não "xkommo.com")
function ehDominioKommo(u: URL) {
  return u.protocol === 'https:' && (u.hostname === 'kommo.com' || u.hostname.endsWith('.kommo.com'));
}

// Testa o link do anexo sem baixar o arquivo: só cabeçalhos, 1 byte. Sem token primeiro; com token só no domínio do Kommo.
async function testarLink(link: string) {
  let u: URL;
  try { u = new URL(link, KOMMO); } catch { return { dominio: 'inválido' }; }
  const doKommo = ehDominioKommo(u);
  const tk = env('KOMMO_TOKEN').trim().replace(/^bearer\s+/i, '').replace(/^["']|["']$/g, '');
  const resultado: Record<string, unknown> = { dominio: u.hostname, dominioDoKommo: doKommo };
  for (const comToken of [false, true]) {
    if (comToken && !doKommo) break;
    try {
      await pausa();
      const h: Record<string, string> = { Range: 'bytes=0-0' };
      if (comToken) h.Authorization = `Bearer ${tk}`;
      const r = await fetch(u.toString(), { headers: h, redirect: 'manual' });
      try { await r.body?.cancel(); } catch { /* */ }
      resultado[comToken ? 'comToken' : 'semToken'] = {
        status: r.status,
        tipo: r.headers.get('content-type') || null,
        tamanhoTotal: r.headers.get('content-range') || r.headers.get('content-length') || null,
        redireciona: r.status >= 300 && r.status < 400,
      };
      if (r.status < 400) break;
    } catch (e) {
      resultado[comToken ? 'comToken' : 'semToken'] = { erro: String((e as Error)?.name || 'falha') };
    }
  }
  return resultado;
}

// número da conversa de um evento: no formato da API v4 (value_after[].message.talk_id), como na kf-tarefas
function talkDoEvento(e: any): number {
  for (const x of (e && e.value_after) || []) { const t = Number(x && x.message && x.message.talk_id); if (t > 0) return t; }
  const m = /conversation (\d+)/.exec(typeof e?.after === 'string' ? e.after : '');
  return m ? Number(m[1]) : 0;
}

async function testarTalk() {
  const j: any = await kommo(`/api/v4/talks/${TALK_TESTE}/messages?limit=30`);
  const ms: any[] = j?._embedded?.messages || j?.messages || [];
  const campos = new Set<string>();
  const midias: any[] = [];
  for (const m of ms) {
    Object.keys(m).forEach(k => campos.add(k));
    if (!['voice', 'audio', 'picture', 'video', 'file'].includes(m.message_type)) continue;
    const a = m.attachment || null;
    midias.push({
      tipo: m.message_type,
      sentido: m.type,
      autor: m.author?.type || null,
      temTexto: !!String(m.text || '').trim(),
      camposDoAnexo: a ? Object.keys(a) : [],
      tipoDoAnexo: a?.type || null,
      temLink: !!(a && a.link),
      link: a && a.link ? await testarLink(String(a.link)) : null,
    });
  }
  return { talk: TALK_TESTE, mensagens: ms.length, camposDaMensagem: [...campos].sort(), midias };
}

async function contarVoz() {
  const desde = Math.floor(Date.now() / 1000) - DIAS_TESTE * 86400;
  const talks = new Set<number>();
  let pagina = 1;
  while (pagina <= 5 && talks.size < LIMITE_TALKS) {
    const j: any = await kommo(`/api/v4/events?filter[type][]=incoming_chat_message&filter[created_at][from]=${desde}&limit=100&page=${pagina}`);
    const evs = j?._embedded?.events || [];
    for (const e of evs) { const t = talkDoEvento(e); if (t > 0) talks.add(t); }
    if (!evs.length || !j?._links?.next) break;
    pagina++;
  }
  let recebidas = 0, vozPaciente = 0, vozEquipe = 0, lidas = 0, falharam = 0;
  for (const t of [...talks].slice(0, LIMITE_TALKS)) {
    try {
      const j: any = await kommo(`/api/v4/talks/${t}/messages?limit=50`);
      const ms = j?._embedded?.messages || j?.messages || [];
      lidas++;
      for (const m of ms) {
        if (Number(m.created_at) < desde) continue;
        if (m.type === 'incoming') { recebidas++; if (['voice', 'audio'].includes(m.message_type)) vozPaciente++; }
        if (m.type === 'outgoing' && ['voice', 'audio'].includes(m.message_type)) vozEquipe++;
      }
    } catch { falharam++; }
  }
  return {
    dias: DIAS_TESTE,
    conversasEncontradas: talks.size,
    conversasLidas: lidas,
    conversasComFalha: falharam,
    mensagensRecebidas: recebidas,
    vozDePaciente: vozPaciente,
    vozDaEquipe: vozEquipe,
    aviso: talks.size >= LIMITE_TALKS ? 'contagem parcial: teto atingido' : null,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ erro: 'use POST' }, 405);
  try {
    const codigo = req.headers.get('x-teste') || '';
    if (HASH_TESTE === 'TROCAR' || !codigo || (await sha256Hex(codigo)) !== HASH_TESTE) return json({ erro: 'acesso negado' }, 403);
    const conversa = await testarTalk();
    const voz = await contarVoz();
    return json({ conversa, voz });
  } catch (e) {
    console.error('kf-teste-audio', String((e as Error)?.message || e).slice(0, 120));
    return json({ erro: 'falha no teste', motivo: String((e as Error)?.message || '').slice(0, 160) }, 500);
  }
});
