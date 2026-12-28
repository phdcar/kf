-- Aquecer as conversas (28/12, Carlos: a conversa já lida quando a equipe abre o app).
-- Trava de execução e ponto da última passada (eventos do Kommo), só para a rotina "aquecer" da função kf-tarefas.
-- Depende de cache-conversas-texto.sql (tarefas_srv_conversas). Aplicada e agendada no banco em 28/12 (Carlos escolheu "Ligar e testar").
-- Horário: 8h às 19h (Brasília) = 11h às 22h UTC, dias úteis, a cada 5 min; e uma passada às 7h50 (Brasília) antes da abertura.

create table if not exists public.tarefas_srv_trava (
  nome text primary key,
  ate timestamptz not null default now(),
  visto bigint not null default 0
);
alter table public.tarefas_srv_trava enable row level security;  -- sem políticas: só service_role, via funções abaixo
revoke all on public.tarefas_srv_trava from anon, authenticated;

-- Pega a trava se estiver livre ou vencida. Devolve true só para quem pegou.
create or replace function public.tarefas_srv_trava_pegar(p_nome text, p_segundos int default 240)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare ok boolean;
begin
  insert into public.tarefas_srv_trava as t (nome, ate) values (p_nome, now() + make_interval(secs => greatest(p_segundos, 30)))
  on conflict (nome) do update set ate = excluded.ate where t.ate < now()
  returning true into ok;
  return coalesce(ok, false);
end $$;

-- Ponto da última passada (segundos desde a época). Zero se nunca rodou.
create or replace function public.tarefas_srv_trava_visto(p_nome text)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce((select visto from public.tarefas_srv_trava where nome = p_nome), 0);
$$;

-- Solta a trava. Com p_visto > 0 grava o ponto da passada; com zero, só solta (não avança o ponto).
create or replace function public.tarefas_srv_trava_soltar(p_nome text, p_visto bigint)
returns void language sql volatile security definer set search_path = '' as $$
  update public.tarefas_srv_trava
  set ate = now(), visto = case when p_visto > 0 then p_visto else visto end
  where nome = p_nome;
$$;

revoke all on function public.tarefas_srv_trava_pegar(text, int) from public, anon, authenticated;
revoke all on function public.tarefas_srv_trava_visto(text) from public, anon, authenticated;
revoke all on function public.tarefas_srv_trava_soltar(text, bigint) from public, anon, authenticated;
grant execute on function public.tarefas_srv_trava_pegar(text, int) to service_role;
grant execute on function public.tarefas_srv_trava_visto(text) to service_role;
grant execute on function public.tarefas_srv_trava_soltar(text, bigint) to service_role;

-- Rotinas. Mesmo formato das existentes (segredo em tarefas.config, chave 'cron').
select cron.schedule('aquecer-conversas-antes', '50 10 * * 1-5', $c$ select net.http_post(url := 'https://jmaghjeoucunvidtqeke.supabase.co/functions/v1/kf-tarefas', headers := jsonb_build_object('Content-Type', 'application/json', 'x-kf-cron', (select v from tarefas.config where k = 'cron')), body := '{"acao":"aquecer"}'::jsonb) $c$);
select cron.schedule('aquecer-conversas', '*/5 11-22 * * 1-5', $c$ select net.http_post(url := 'https://jmaghjeoucunvidtqeke.supabase.co/functions/v1/kf-tarefas', headers := jsonb_build_object('Content-Type', 'application/json', 'x-kf-cron', (select v from tarefas.config where k = 'cron')), body := '{"acao":"aquecer"}'::jsonb) $c$);
