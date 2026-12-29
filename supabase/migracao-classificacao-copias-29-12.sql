-- Classificação das cópias (29/12, pedido do Carlos aprovado no cartão): cada cópia cruzada fica como
-- "enviada igual", "com ajuste" ou "não enviada", e as perguntas simples (endereço, estacionamento, nota fiscal,
-- como funciona) são marcadas por categoria, sem texto. Resumo só na aba do Carlos.
-- Também tira do cruzamento as linhas 4 e 5 (lead 38930888, registradas no lead errado). Só depois do OK do coordenador.
-- NÃO aplicar sem o coordenador.

alter table tarefas.copias add column if not exists pergunta text;
alter table tarefas.copias add column if not exists ignorada boolean not null default false;
alter table tarefas.copias add column if not exists envio_resultado text;
alter table tarefas.copias add column if not exists envio_verificado_em timestamptz;

-- linhas registradas no lead errado (caso de 29/12): ficam de fora de tudo
update tarefas.copias set ignorada = true where id in (4, 5) and lead = 38930888;

-- a rotina classifica o envio no dia seguinte à cópia e fecha a conversa aos 7 dias (sem contar duas vezes)
create or replace function public.tarefas_srv_copias_pendentes(p_limite int default 20)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select c.id, c.lead, c.texto, c.em, c.envio_resultado,
           (c.em < now() - interval '7 days') as ciclo
    from tarefas.copias c
    where not c.ignorada and c.tentativas < 5
      and c.em < now() - interval '1 day' and c.em > now() - interval '60 days'
      and (c.envio_verificado_em is null or (c.verificado_em is null and c.em < now() - interval '7 days'))
    order by c.tentativas, c.em limit greatest(p_limite, 1)) x;
$$;

-- saída do envio (igual, com ajuste, não enviada) e a pergunta simples; grava uma vez só
create or replace function public.tarefas_srv_copia_envio(p_id bigint, p_resultado text, p_pergunta text)
returns void language sql volatile security definer set search_path = '' as $$
  update tarefas.copias set envio_resultado = p_resultado, pergunta = p_pergunta, envio_verificado_em = now()
  where id = p_id and envio_verificado_em is null;
$$;

-- contagem por resultado e pergunta, só das cópias cruzadas e não ignoradas (sem texto, sem lead)
create or replace function public.tarefas_srv_copias_classes()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(g), '[]'::jsonb) from (
    select envio_resultado as resultado, pergunta, count(*) as n
    from tarefas.copias
    where envio_verificado_em is not null and not ignorada
    group by envio_resultado, pergunta) g;
$$;

-- o resumo por sugestão também deixa de fora as linhas ignoradas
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
    where not ignorada
    group by tela, ideia, situacao, origem, abordagem) g;
$$;

revoke all on function public.tarefas_srv_copia_envio(bigint, text, text) from public, anon, authenticated;
revoke all on function public.tarefas_srv_copias_classes() from public, anon, authenticated;
grant execute on function public.tarefas_srv_copia_envio(bigint, text, text) to service_role;
grant execute on function public.tarefas_srv_copias_classes() to service_role;
