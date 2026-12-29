-- Classificação das cópias (29/12, pedido do Carlos aprovado no cartão): cada cópia cruzada fica como
-- "enviada igual", "com ajuste" ou "não enviada", e as perguntas simples (endereço, estacionamento, nota fiscal,
-- como funciona) são marcadas por categoria, sem texto. Resumo só na aba do Carlos.
-- Também tira do cruzamento as linhas 4 e 5 (lead 38930888, registradas no lead errado). Só depois do OK do coordenador.
-- NÃO aplicar sem o coordenador.

alter table tarefas.copias add column if not exists pergunta text;
alter table tarefas.copias add column if not exists ignorada boolean not null default false;

-- linhas registradas no lead errado (caso de 29/12): ficam de fora de tudo
update tarefas.copias set ignorada = true where id in (4, 5) and lead = 38930888;

-- a rotina não cruza o que foi marcado como ignorado
create or replace function public.tarefas_srv_copias_pendentes(p_limite int default 20)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select c.id, c.lead, c.texto, c.em from tarefas.copias c
    where c.verificado_em is null and not c.ignorada and c.tentativas < 5
      and c.em < now() - interval '7 days' and c.em > now() - interval '60 days'
    order by c.tentativas, c.em limit greatest(p_limite, 1)) x;
$$;

-- categoria da pergunta simples (ou nula), gravada depois do cruzamento
create or replace function public.tarefas_srv_copia_pergunta(p_id bigint, p_pergunta text)
returns void language sql volatile security definer set search_path = '' as $$
  update tarefas.copias set pergunta = p_pergunta where id = p_id;
$$;

-- contagem por resultado e pergunta, só das cópias cruzadas e não ignoradas (sem texto, sem lead)
create or replace function public.tarefas_srv_copias_classes()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(g), '[]'::jsonb) from (
    select resultado, pergunta, count(*) as n
    from tarefas.copias
    where verificado_em is not null and not ignorada
    group by resultado, pergunta) g;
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

revoke all on function public.tarefas_srv_copia_pergunta(bigint, text) from public, anon, authenticated;
revoke all on function public.tarefas_srv_copias_classes() from public, anon, authenticated;
grant execute on function public.tarefas_srv_copia_pergunta(bigint, text) to service_role;
grant execute on function public.tarefas_srv_copias_classes() to service_role;
