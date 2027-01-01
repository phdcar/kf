// Vigia do Plano KF (29/12, pedido do Carlos). Função própria: não importa nada da kf-tarefas.
// Chamada pelo pg_cron (kf-vigia, a cada 15 min) com o segredo do cron, guardado só no banco.
// Lê os batimentos gravados no banco (rotinas da kf-tarefas e da própria rotina) e avisa o Carlos
// quando uma rotina não bateu no prazo. Se a kf-tarefas cair, o batimento para de chegar e este aviso sai mesmo assim.
// Chaves VAPID e segredo do cron ficam só no banco: nunca no código nem no registro.
// Sem dado de paciente, nome, telefone, chave ou link no aviso.
import webpush from 'npm:web-push@3.6.7';

const URL_DB = Deno.env.get('SUPABASE_URL') || '';
const SRK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

async function rpc(fn: string, body: unknown) {
  const r = await fetch(`${URL_DB}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`db ${fn}: ${r.status}`);  // só o código, nunca o corpo
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

// Nomes e textos das rotinas (cópia enxuta do aviso da kf-tarefas, só para rotinas)
const NOME: Record<string, string> = {
  'rotina-aquecer': 'rotina de 5 minutos (aquecer as conversas)',
  'rotina-cruzar': 'rotina diária de cruzar as cópias',
  'rotina-descartar': 'arquivo de áudios (descarte diário)',
  'rotina-lembrete-9h': 'lembrete das 9h',
  'rotina-lembrete-15h': 'lembrete das 15h',
};

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ erro: 'use POST' }, 405);
  try {
    const segredo = req.headers.get('x-kf-cron') || '';
    if (await rpc('tarefas_srv_cron_valido', { p_segredo: segredo }) !== true) return json({ erro: 'acesso negado' }, 403);

    const paradas: string[] = (await rpc('tarefas_srv_rotinas_paradas', {})) || [];
    if (!paradas.length) return json({ paradas: 0, avisos: 0 });

    // um aviso por rotina parada; a marcação garante que não repete enquanto estiver parada
    const acoes: { servico: string; acao: string }[] = (await rpc('tarefas_srv_saude_marcar', {
      p_eventos: paradas.map(s => ({ s, ok: false, c: 'sem rodar', lim: 1 })),
    })) || [];
    if (!acoes.length) return json({ paradas: paradas.length, avisos: 0 });

    const d = await rpc('tarefas_srv_push_dono', {});
    if (!d?.vapid_pub || !d?.vapid_priv || !(d.subs || []).length) return json({ paradas: paradas.length, avisos: 0, motivo: 'sem aparelho ou chave' });
    webpush.setVapidDetails('https://phdcar.github.io/kf/', d.vapid_pub, d.vapid_priv);

    let enviados = 0;
    for (const a of acoes) {
      const nome = NOME[a.servico] || a.servico;
      const t = a.acao === 'volta'
        ? { titulo: `Plano KF: ${nome} voltou`, corpo: 'Voltou a rodar. Nada a fazer.' }
        : { titulo: `Plano KF: ${nome} parou`, corpo: 'Não rodou no horário esperado. Confira o agendamento no pg_cron e o último retorno no pg_net.' };
      for (const sub of d.subs) {
        try { await webpush.sendNotification(sub, JSON.stringify({ ...t, url: './#carlos', tag: 'kf-aviso-' + a.servico }), { TTL: 3600 }); enviados++; }
        catch (e) { console.error('kf-vigia aviso', (e as any)?.statusCode); }
      }
    }
    return json({ paradas: paradas.length, avisos: acoes.length, enviados });
  } catch (e) {
    console.error('kf-vigia', String((e as Error)?.message || e).slice(0, 80));
    return json({ erro: 'Erro no vigia' }, 500);
  }
});
