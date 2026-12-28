// Função TEMPORÁRIA de medição dos áudios do Kommo (28/12). Só leitura no Kommo; nada é gravado no banco.
// Sem conteúdo, nome, telefone, link nem áudio nas respostas ou nos registros.
// POST JSON, com o header x-kf-cron (mesmo segredo das rotinas da kf-tarefas). Implantar com "Verify JWT" desligado.
//   { modo: 'contar', de: 'AAAA-MM-DD', ate: 'AAAA-MM-DD', pagina?: 1, ja?: [talk_ids já contadas] }
//       -> { contagem: [{dia, tipo, lado, autor, n}], conversas_com_audio: [talk_ids], lidas: [talk_ids], pagina, pronto, cortado, truncadas }
//          Para antes de ~110 s. Para continuar, chame de novo com a 'pagina' e os 'lidas' acumulados em 'ja'.
//   { modo: 'medir', talks: [talk_ids] }
//       -> { medidos: [{talk, tipo, lado, formato, codec, bytes, duracao_s, kbps, ...}], sem_audio: [talk_ids] }
//          No máximo 20 áudios por chamada. Formato desconhecido é dito como tal, sem estimativa.
const env = (k: string) => Deno.env.get(k) || '';
const URL_DB = env('SUPABASE_URL');
const SRK = env('SUPABASE_SERVICE_ROLE_KEY');
const KOMMO = 'https://kfclnc979.kommo.com';
const AUDIO_HOSTS = ['drive-c.kommo.com', 'storage.googleapis.com'];
const AUDIO_TIPOS = ['voice', 'audio'];
const AUDIO_MAX_BYTES = 5_000_000, AUDIO_TIMEOUT_MS = 12_000, MEDIR_MAX = 20, CONTAR_MAX_MS = 110_000;
const pausa = (ms: number) => new Promise(r => setTimeout(r, ms));
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });

async function rpc(fn: string, body: unknown) {
  const r = await fetch(`${URL_DB}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`rpc ${fn}: ${r.status}`);
  return r.json();
}

// Leitura do Kommo, com o mesmo tratamento do token e do domínio de API da kf-tarefas. Erro leva só o caminho e o código.
async function kommo(path: string) {
  const tk = env('KOMMO_TOKEN').trim().replace(/^bearer\s+/i, '').replace(/^["']|["']$/g, '');
  if (!tk) throw new Error('sem KOMMO_TOKEN');
  const h = { Authorization: `Bearer ${tk}`, Accept: 'application/json' };
  let r = await fetch(KOMMO + path, { headers: h });
  if (r.status === 401) {
    let api = '';
    try { const b = tk.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); api = JSON.parse(atob(b + '='.repeat((4 - b.length % 4) % 4))).api_domain || ''; } catch { /* */ }
    try { await r.body?.cancel(); } catch { /* */ }
    if (api) { const r2 = await fetch(`https://${api}${path}`, { headers: h }); if (r2.status !== 401) r = r2; else { try { await r2.body?.cancel(); } catch { /* */ } } }
  }
  if (r.status === 204) return null;
  if (!r.ok) { try { await r.body?.cancel(); } catch { /* */ } throw new Error(`Kommo ${path.split('?')[0]}: ${r.status}`); }
  return r.json();
}

// Conversa de um evento de mensagem recebida (mesmo critério da kf-tarefas).
function talkDoEvento(e: any) {
  const v = (e && e.value_after) || [];
  for (const x of v) { const t = Number(x && x.message && x.message.talk_id); if (t > 0) return t; }
  return 0;
}

// Dia no fuso da conta (Brasília, -03:00 fixo desde 2019).
const diaDe = (ts: number) => new Date((ts - 3 * 3600) * 1000).toISOString().slice(0, 10);
const segundos = (dia: string, fim: boolean) => Math.floor(Date.parse(`${dia}T${fim ? '23:59:59' : '00:00:00'}-03:00`) / 1000);

// BEGIN medir-cabecalho (28/12)
// Lê o cabeçalho de um áudio já baixado (só na memória). Trecho sem tipos de propósito: tests/medir-cabecalho.test.js lê este bloco.
function medirCabecalho(b) {
  const ascii = (i, n) => String.fromCharCode(...b.slice(i, i + n));
  const achar = (texto, de, ate) => {
    const t = new TextEncoder().encode(texto);
    for (let i = de; i <= Math.min(ate, b.length - t.length); i++) {
      let ok = true;
      for (let k = 0; k < t.length; k++) if (b[i + k] !== t[k]) { ok = false; break; }
      if (ok) return i;
    }
    return -1;
  };
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u64le = (i) => dv.getUint32(i, true) + dv.getUint32(i + 4, true) * 4294967296;
  const arred = (x) => (x == null || !isFinite(x)) ? null : Math.round(x * 100) / 100;
  if (ascii(0, 4) === 'OggS') {
    // duração pela última página Ogg (granule em amostras de 48 kHz), descontado o pre-skip do Opus
    let fim = -1;
    for (let i = b.length - 27; i >= 0; i--) {
      if (b[i] === 0x4f && b[i + 1] === 0x67 && b[i + 2] === 0x67 && b[i + 3] === 0x53 && b[i + 4] === 0) { fim = i; break; }
    }
    const h = achar('OpusHead', 0, 4096);
    if (h < 0) return { formato: 'ogg', codec: 'desconhecido', duracao_s: null };
    const canais = b[h + 9], preSkip = dv.getUint16(h + 10, true), taxaOrig = dv.getUint32(h + 12, true);
    const granule = fim >= 0 ? u64le(fim + 6) : null;
    return { formato: 'ogg', codec: 'opus', canais, taxa_original_hz: taxaOrig, duracao_s: granule == null ? null : arred((granule - preSkip) / 48000) };
  }
  if (ascii(4, 4) === 'ftyp') {
    // duração pelo mvhd (timescale e duration), versão 0 ou 1; big-endian
    let dur = null;
    const m = achar('mvhd', 0, b.length - 4);
    if (m >= 0) {
      const c = m + 4;
      const v = b[c];
      const esc = v === 1 ? dv.getUint32(c + 20) : dv.getUint32(c + 12);
      const dura = v === 1 ? dv.getUint32(c + 24) * 4294967296 + dv.getUint32(c + 28) : dv.getUint32(c + 16);
      dur = esc ? dura / esc : null;
    }
    const codec = achar('Opus', 0, b.length - 4) >= 0 ? 'opus' : achar('mp4a', 0, b.length - 4) >= 0 ? 'aac (mp4a)' : 'desconhecido';
    return { formato: 'mp4', marca: ascii(8, 4).trim(), codec, duracao_s: arred(dur) };
  }
  if (ascii(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return { formato: 'mp3', codec: 'mp3', duracao_s: null };
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { formato: 'webm', codec: 'desconhecido', duracao_s: null };
  if (ascii(0, 4) === 'RIFF') return { formato: 'wav', codec: 'pcm (provável)', duracao_s: null };
  return { formato: 'desconhecido', inicio_hex: [...b.slice(0, 4)].map(x => x.toString(16).padStart(2, '0')).join(''), duracao_s: null };
}
// END medir-cabecalho

// Baixa um áudio só na memória, seguindo o redirecionamento apenas para os domínios da lista.
async function baixarAudio(link: string): Promise<{ bytes: Uint8Array; tipo: string; grande: boolean } | null> {
  let u: URL;
  try { u = new URL(link, KOMMO); } catch { return null; }
  for (let salto = 0; salto < 3; salto++) {
    if (u.protocol !== 'https:' || !AUDIO_HOSTS.includes(u.hostname)) return null;
    const r = await fetch(u.toString(), { redirect: 'manual', signal: AbortSignal.timeout(AUDIO_TIMEOUT_MS) });
    if (r.status >= 300 && r.status < 400) { const loc = r.headers.get('location'); try { await r.body?.cancel(); } catch { /* */ } if (!loc) return null; u = new URL(loc, u); continue; }
    if (!r.ok) { try { await r.body?.cancel(); } catch { /* */ } return null; }
    const tam = Number(r.headers.get('content-length') || 0);
    if (tam > AUDIO_MAX_BYTES) { try { await r.body?.cancel(); } catch { /* */ } return { bytes: new Uint8Array(0), tipo: r.headers.get('content-type') || '', grande: true }; }
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (!bytes.length) return null;
    if (bytes.length > AUDIO_MAX_BYTES) return { bytes: new Uint8Array(0), tipo: r.headers.get('content-type') || '', grande: true };
    return { bytes, tipo: r.headers.get('content-type') || '', grande: false };
  }
  return null;
}

async function lerMensagens(talk: number): Promise<any[]> {
  const j: any = await kommo(`/api/v4/talks/${talk}/messages?limit=100`);
  return j?._embedded?.messages || j?.messages || (Array.isArray(j) ? j : []);
}

async function contar(corpo: any) {
  const de = segundos(String(corpo.de), false), ate = segundos(String(corpo.ate), true);
  if (!(de > 0) || !(ate > de) || ate - de > 31 * 86400) return { erro: 'intervalo inválido (até 31 dias)' };
  const ja = new Set<number>((corpo.ja || []).map(Number));
  const inicio = Date.now();
  const contagem: Record<string, number> = {};
  const comAudio = new Set<number>(), lidas: number[] = [];
  let pagina = Number(corpo.pagina) || 1, pronto = false, cortado = false, truncadas = 0;
  for (;;) {
    const j: any = await kommo(`/api/v4/events?filter[type][]=incoming_chat_message&filter[created_at][from]=${de}&filter[created_at][to]=${ate}&order[created_at]=asc&limit=100&page=${pagina}`);
    const ev: any[] = j?._embedded?.events || [];  // 204 vem como null
    const talks = [...new Set(ev.map(talkDoEvento).filter((t: number) => t > 0))];
    let parou = false;
    for (const t of talks) {
      if (ja.has(t)) continue;
      if (Date.now() - inicio > CONTAR_MAX_MS) { parou = true; break; }
      const ms = await lerMensagens(t);
      if (ms.length >= 100) truncadas++;
      for (const m of ms) {
        const ts = Number(m?.created_at) || 0;
        if (ts < de || ts > ate) continue;
        const tipo = String(m.message_type || m.kind || '?');
        const chave = `${diaDe(ts)}|${tipo}|${m.type || '?'}|${m.author?.type || '?'}`;
        contagem[chave] = (contagem[chave] || 0) + 1;
        if (AUDIO_TIPOS.includes(tipo)) comAudio.add(t);
      }
      lidas.push(t);
      ja.add(t);
      await pausa(350);  // ritmo do Kommo, o mesmo da rotina aquecer
    }
    if (parou) { cortado = true; break; }
    if (ev.length < 100) { pronto = true; break; }
    pagina++;
  }
  const lista = Object.entries(contagem).map(([k, n]) => {
    const [dia, tipo, lado, autor] = k.split('|');
    return { dia, tipo, lado, autor, n };
  }).sort((a, b) => a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0);
  return { contagem: lista, conversas_com_audio: [...comAudio], lidas, pagina, pronto, cortado, truncadas };
}

async function medir(corpo: any) {
  const talks: number[] = (corpo.talks || []).map(Number).filter((t: number) => t > 0);
  const medidos: any[] = [], semAudio: number[] = [];
  let feitos = 0;
  for (const t of talks) {
    if (feitos >= MEDIR_MAX) break;
    const ms = await lerMensagens(t);
    const audios = ms.filter(m => AUDIO_TIPOS.includes(String(m.message_type || m.kind || '')) && m.attachment?.link);
    if (!audios.length) semAudio.push(t);
    for (const m of audios) {
      if (feitos >= MEDIR_MAX) break;
      feitos++;
      const base = { talk: t, tipo: String(m.message_type || m.kind), lado: m.type || '?', autor: m.author?.type || '?' };
      let dl: Awaited<ReturnType<typeof baixarAudio>> = null;
      try { dl = await baixarAudio(String(m.attachment.link)); } catch { dl = null; }
      if (!dl) { medidos.push({ ...base, resultado: 'não baixou (host, status ou tamanho)' }); continue; }
      if (dl.grande) { medidos.push({ ...base, resultado: 'maior que o limite de 5 MB' }); continue; }
      const info = medirCabecalho(dl.bytes);
      const kbps = info.duracao_s ? Math.round((dl.bytes.length * 8) / info.duracao_s / 100) / 10 : null;
      medidos.push({ ...base, content_type: dl.tipo, bytes: dl.bytes.length, ...info, kbps });
      await pausa(350);
    }
    await pausa(350);
  }
  return { medidos, sem_audio: semAudio };
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ erro: 'use POST' }, 405);
  if (await rpc('tarefas_srv_cron_valido', { p_segredo: req.headers.get('x-kf-cron') || '' }) !== true) return json({ erro: 'acesso negado' }, 403);
  let corpo: any;
  try { corpo = await req.json(); } catch { return json({ erro: 'corpo inválido' }, 400); }
  try {
    if (corpo.modo === 'contar') return json(await contar(corpo));
    if (corpo.modo === 'medir') return json(await medir(corpo));
    return json({ erro: 'modo desconhecido' }, 400);
  } catch (e) {
    // só o caminho e o código do Kommo, nunca link, token ou conteúdo
    return json({ erro: String((e as Error)?.message || 'falha').slice(0, 120) }, 502);
  }
});
