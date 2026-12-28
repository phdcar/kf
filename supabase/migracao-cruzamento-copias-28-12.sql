-- Cruzamento das cópias (Carlos, 28/12): depois de 7 dias, cada cópia recebe o resultado (usada, editada, não usada,
-- não enviada), se a paciente respondeu, se agendou e se pagou, e se a sugestão pode ganhar peso (regra de texto de 28/12).
-- Não guarda texto de mensagem enviada. Escrita só pela função kf-tarefas (service_role).
-- NÃO aplicar sem OK do Carlos. Agendamento e pagamento ficam nulos até a fonte ser confirmada.

alter table tarefas.copias add column if not exists permitido boolean;
alter table tarefas.copias add column if not exists respondeu boolean;
alter table tarefas.copias add column if not exists agendou boolean;
alter table tarefas.copias add column if not exists pagou boolean;
alter table tarefas.copias add column if not exists verificado_em timestamptz;
alter table tarefas.copias add column if not exists tentativas int not null default 0;

-- Cópias vencidas (7 dias ou mais, até 60 dias) ainda sem cruzamento.
create or replace function public.tarefas_srv_copias_pendentes(p_limite int default 20)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select c.id, c.lead, c.texto, c.em from tarefas.copias c
    where c.verificado_em is null and c.tentativas < 5 and c.em < now() - interval '7 days' and c.em > now() - interval '60 days'
    order by c.tentativas, c.em limit greatest(p_limite, 1)) x;
$$;

-- Uma falha conta como tentativa; depois de 5, a cópia sai da fila (não trava as outras).
create or replace function public.tarefas_srv_copia_falhou(p_id bigint)
returns void language sql volatile security definer set search_path = '' as $$
  update tarefas.copias set tentativas = tentativas + 1 where id = p_id;
$$;
revoke all on function public.tarefas_srv_copia_falhou(bigint) from public, anon, authenticated;
grant execute on function public.tarefas_srv_copia_falhou(bigint) to service_role;

create or replace function public.tarefas_srv_copia_cruzar(p_id bigint, p_resultado text, p_respondeu boolean,
  p_agendou boolean, p_pagou boolean, p_permitido boolean)
returns void language sql volatile security definer set search_path = '' as $$
  update tarefas.copias
  set resultado = p_resultado, respondeu = p_respondeu, agendou = p_agendou, pagou = p_pagou,
      permitido = p_permitido, verificado_em = now()
  where id = p_id;
$$;

-- Agregados para a aba do Carlos: nenhum texto, lead ou nome sai daqui.
create or replace function public.tarefas_srv_copias_resumo()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(g), '[]'::jsonb) from (
    select tela, ideia, situacao, origem, abordagem,
           count(*) as n,
           count(*) filter (where resultado in ('usada', 'editada')) as enviadas,
           count(*) filter (where resultado in ('usada', 'editada') and respondeu is not null) as resp_den,
           count(*) filter (where resultado in ('usada', 'editada') and respondeu) as respondeu,
           count(*) filter (where resultado in ('usada', 'editada') and agendou is not null) as agen_den,
           count(*) filter (where resultado in ('usada', 'editada') and agendou) as agendou,
           count(*) filter (where resultado in ('usada', 'editada') and permitido) as permitidas
    from tarefas.copias
    group by tela, ideia, situacao, origem, abordagem) g;
$$;

revoke all on function public.tarefas_srv_copias_pendentes(int) from public, anon, authenticated;
revoke all on function public.tarefas_srv_copia_cruzar(bigint, text, boolean, boolean, boolean, boolean) from public, anon, authenticated;
revoke all on function public.tarefas_srv_copias_resumo() from public, anon, authenticated;
grant execute on function public.tarefas_srv_copias_pendentes(int) to service_role;
grant execute on function public.tarefas_srv_copia_cruzar(bigint, text, boolean, boolean, boolean, boolean) to service_role;
grant execute on function public.tarefas_srv_copias_resumo() to service_role;

-- Confere o segredo da rotina (o mesmo guardado em tarefas.config, usado pelos lembretes). Não cria segredo novo.
create or replace function public.tarefas_srv_cron_valido(p_segredo text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_segredo is not null and p_segredo <> '' and p_segredo is not distinct from (select v from tarefas.config where k = 'cron');
$$;
revoke all on function public.tarefas_srv_cron_valido(text) from public, anon, authenticated;
grant execute on function public.tarefas_srv_cron_valido(text) to service_role;

-- Rotina diária, 05:20 (depois da virada do dia), no mesmo modelo dos lembretes. Só se pg_net e pg_cron existirem.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') and exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    perform cron.schedule('copias-cruzar-diario', '20 5 * * *', $c$ select net.http_post(url := 'https://jmaghjeoucunvidtqeke.supabase.co/functions/v1/kf-tarefas', headers := jsonb_build_object('Content-Type', 'application/json', 'x-kf-cron', (select v from tarefas.config where k = 'cron')), body := '{"acao":"cruzar_copias"}'::jsonb) $c$);
  end if;
end $$;
