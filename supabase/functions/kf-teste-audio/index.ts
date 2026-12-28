// TEMPORÁRIA (28/12, pedido do Carlos via coordenador): mede como o Kommo entrega os áudios das pacientes.
// Só GET. Não salva nada, não envia áudio a ninguém e não devolve conteúdo de conversa, nome, telefone nem link completo.
// Acesso: só o dono (papel 'dono'), com a mesma chave da kf-tarefas. Remover depois do teste.
// Uso: POST {"chave": "...", "talk": 4370} -> nomes de campos, tipo de anexo, domínio do link, status HTTP e tamanho.
//      POST {"chave": "...", "contar_dias": 7} -> quantas mensagens de voz de pacientes nos últimos N dias (só números).

const env = (k: string) => Deno.env.get(k) || '';
const URL_DB = env('SUPABASE_URL');
const SRK = env('SUPABASE_SERVICE_ROLE_KEY');
const KOMMO = 'https://kfclnc979.kommo.com';
const PAUSA_MS = 350;               // ritmo: no máximo ~3 chamadas por segundo ao Kommo
const LIMITE_TALKS = 80;            // teto da contagem
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (x: unknown, s = 200) => new Response(JSON.stringify(x), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
const pausa = () => new Promise(r => setTimeout(r, PAUSA_MS));

async function rpc(fn: string, body: unknown) {
  const r = await fetch(`${URL_DB}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`db ${fn}: ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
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

// Testa o link do anexo sem baixar o arquivo: só cabeçalhos e o começo (1 byte).
// Sem token primeiro; com o token só se o domínio for do Kommo.
async function testarLink(link: string) {
  let u: URL;
  try { u = new URL(link, KOMMO); } catch { return { dominio: 'inválido' }; }
  const doKommo = u.hostname.endsWith('kommo.com');
  const tk = env('KOMMO_TOKEN').trim().replace(/^bearer\s+/i, '').replace(/^["']|["']$/g, '');
  const resultado: Record<string, unknown> = { dominio: u.hostname, mesmoDominioKommo: doKommo };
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
      if (r.status < 400 && r.status !== 401 && r.status !== 403) break;
    } catch (e) {
      resultado[comToken ? 'comToken' : 'semToken'] = { erro: String((e as Error)?.name || 'falha') };
    }
  }
  return resultado;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ erro: 'use POST' }, 405);
  try {
    const q = await req.json().catch(() => ({}));
    const eu = typeof q.chave === 'string' && q.chave.length >= 12 ? await rpc('tarefas_srv_quem', { p_chave: q.chave }) : null;
    if (!eu || eu.papel !== 'dono') return json({ erro: 'acesso negado' }, 403);

    if (q.contar_dias) {
      const dias = Math.min(Math.max(Number(q.contar_dias) || 7, 1), 14);
      const desde = Math.floor(Date.now() / 1000) - dias * 86400;
      const talks = new Set<number>();
      let pagina = 1;
      while (pagina <= 5 && talks.size < LIMITE_TALKS) {
        const j: any = await kommo(`/api/v4/events?filter[type][]=incoming_chat_message&filter[created_at][from]=${desde}&limit=100&page=${pagina}`);
        const evs = j?._embedded?.events || [];
        for (const e of evs) { const m = /conversation (\d+)/.exec(String(e.after || '')); if (m) talks.add(Number(m[1])); }
        if (!evs.length || !j?._links?.next) break;
        pagina++;
      }
      let mensagensRecebidas = 0, vozPaciente = 0, vozEquipe = 0, talksLidas = 0;
      for (const t of [...talks].slice(0, LIMITE_TALKS)) {
        try {
          const j: any = await kommo(`/api/v4/talks/${t}/messages?limit=50`);
          const ms = j?._embedded?.messages || j?.messages || [];
          talksLidas++;
          for (const m of ms) {
            if (Number(m.created_at) < desde) continue;
            if (m.type === 'incoming') { mensagensRecebidas++; if (['voice', 'audio'].includes(m.message_type)) vozPaciente++; }
            if (m.type === 'outgoing' && ['voice', 'audio'].includes(m.message_type)) vozEquipe++;
          }
        } catch { /* conversa sem acesso: conta como não lida */ }
      }
      return json({ dias, conversasEncontradas: talks.size, conversasLidas: talksLidas, mensagensRecebidas, vozDePaciente: vozPaciente, vozDaEquipe: vozEquipe, aviso: talks.size >= LIMITE_TALKS ? 'contagem parcial: teto atingido' : null });
    }

    const talk = Number(q.talk) || 0;
    if (!(talk > 0)) return json({ erro: 'informe talk' }, 400);
    const j: any = await kommo(`/api/v4/talks/${talk}/messages?limit=30`);
    const ms: any[] = j?._embedded?.messages || j?.messages || [];
    const campos = new Set<string>();
    const amostra: any[] = [];
    for (const m of ms) {
      Object.keys(m).forEach(k => campos.add(k));
      if (!['voice', 'audio', 'picture', 'video', 'file'].includes(m.message_type)) continue;
      const a = m.attachment || null;
      const linkInfo = a && a.link ? await testarLink(String(a.link)) : null;
      amostra.push({
        tipo: m.message_type,
        sentido: m.type,
        autor: m.author?.type || null,
        temTexto: !!String(m.text || '').trim(),
        camposDoAnexo: a ? Object.keys(a) : [],
        tipoDoAnexo: a?.type || null,
        temLink: !!(a && a.link),
        link: linkInfo,
      });
    }
    return json({ talk, mensagens: ms.length, camposDaMensagem: [...campos].sort(), midias: amostra });
  } catch (e) {
    console.error('kf-teste-audio', String((e as Error)?.message || e).slice(0, 120));
    return json({ erro: 'falha no teste', motivo: String((e as Error)?.message || '').slice(0, 160) }, 500);
  }
});
