-- Cruzamento das cópias (Carlos, 28/12): depois de 7 dias, cada cópia recebe o resultado (usada, editada, não usada,
-- não enviada), se a paciente respondeu, se agendou e se pagou, e se a sugestão pode ganhar peso (regra de texto de 28/12).
-- Não guarda texto de mensagem enviada. Escrita só pela função kf-tarefas (service_role).
-- NÃO aplicar sem OK do Carlos. Agendamento e pagamento ficam nulos até a fonte ser confirmada.

alter table tarefas.copias add column if not exists permitido boolean;
alter table tarefas.copias add column if not exists respondeu boolean;
alter table tarefas.copias add column if not exists agendou boolean;
alter table tarefas.copias add column if not exists pagou boolean;
alter table tarefas.copias add column if not exists verificado_em timestamptz;

-- Cópias vencidas (7 dias ou mais, até 60 dias) ainda sem cruzamento.
create or replace function public.tarefas_srv_copias_pendentes(p_limite int default 20)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select c.id, c.lead, c.texto, c.em from tarefas.copias c
    where c.verificado_em is null and c.em < now() - interval '7 days' and c.em > now() - interval '60 days'
    order by c.em limit greatest(p_limite, 1)) x;
$$;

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
    select tela, ideia, situacao, origem, abordagem, coalesce(permitido, false) as permitido,
           count(*) as n, count(verificado_em) as cruzadas,
           count(*) filter (where respondeu) as respondeu,
           count(*) filter (where agendou) as agendou,
           count(*) filter (where pagou) as pagou
    from tarefas.copias
    group by tela, ideia, situacao, origem, abordagem, coalesce(permitido, false)) g;
$$;

revoke all on function public.tarefas_srv_copias_pendentes(int) from public, anon, authenticated;
revoke all on function public.tarefas_srv_copia_cruzar(bigint, text, boolean, boolean, boolean, boolean) from public, anon, authenticated;
revoke all on function public.tarefas_srv_copias_resumo() from public, anon, authenticated;
grant execute on function public.tarefas_srv_copias_pendentes(int) to service_role;
grant execute on function public.tarefas_srv_copia_cruzar(bigint, text, boolean, boolean, boolean, boolean) to service_role;
grant execute on function public.tarefas_srv_copias_resumo() to service_role;
