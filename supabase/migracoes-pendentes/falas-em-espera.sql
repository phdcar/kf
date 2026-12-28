-- Falas na lista de espera (28/12, Carlos: ao abrir o app, a equipe já vê o que a pessoa disse).
-- Acrescenta a hora, o lado e o tipo da mensagem ao cache (cache-conversas-texto.sql) e uma leitura de uma linha por conversa.
-- Depende de cache-conversas-texto.sql. NÃO aplicar sem OK do Carlos, pelo chat do projeto.

alter table public.tarefas_srv_conversas add column if not exists em_msg bigint;      -- hora da mensagem (segundos desde a época)
alter table public.tarefas_srv_conversas add column if not exists interna boolean not null default false;  -- resposta de quem da equipe
alter table public.tarefas_srv_conversas add column if not exists tipo text not null default 'text';      -- tipo do Kommo (text, voice, picture...)
create index if not exists tarefas_srv_conversas_talk_idx on public.tarefas_srv_conversas (talk_id, em_msg);

-- Uma linha por conversa: a última mensagem guardada e as da paciente depois da última resposta interna da equipe.
-- Uma linha por conversa evita o limite de 1000 linhas do PostgREST. Só a função (chave de serviço) lê.
create or replace function public.tarefas_srv_falas(p_talks bigint[])
returns table (talk_id bigint, ultima bigint, pendentes jsonb)
language sql stable security definer set search_path = '' as $$
  with base as (
    select c.* from public.tarefas_srv_conversas c
    where c.talk_id = any(p_talks) and c.criado_em > now() - interval '7 days' and c.em_msg is not null
  ),
  corte as (
    select b.talk_id, coalesce(max(b.em_msg) filter (where b.quem = 'equipe' and b.interna), 0) as ult_equipe
    from base b group by b.talk_id
  )
  select b.talk_id, max(b.em_msg) as ultima,
    coalesce(jsonb_agg(jsonb_build_object('texto', b.texto, 'tipo', b.tipo, 'transcrito', b.transcrito, 'quando', b.em_msg)
      order by b.em_msg) filter (where b.quem = 'paciente' and b.em_msg > k.ult_equipe), '[]'::jsonb) as pendentes
  from base b join corte k on k.talk_id = b.talk_id
  group by b.talk_id;
$$;
revoke all on function public.tarefas_srv_falas(bigint[]) from public, anon, authenticated;
grant execute on function public.tarefas_srv_falas(bigint[]) to service_role;

-- Lista de espera para a rotina (28/12): a função guarda as conversas da lista que precisam de cache (sem cache ou atrasadas);
-- a rotina completa essas, mesmo sem mensagem nova. Uma linha só, na própria tabela de trava.
alter table public.tarefas_srv_trava add column if not exists talks bigint[] not null default '{}';
create or replace function public.tarefas_srv_espera_guardar(p_talks bigint[])
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.tarefas_srv_trava (nome, ate, visto, talks) values ('espera', now(), 0, coalesce(p_talks, '{}'))
  on conflict (nome) do update set talks = excluded.talks;
$$;
create or replace function public.tarefas_srv_espera_ler()
returns bigint[] language sql stable security definer set search_path = '' as $$
  select coalesce((select talks from public.tarefas_srv_trava where nome = 'espera'), '{}'::bigint[]);
$$;
revoke all on function public.tarefas_srv_espera_guardar(bigint[]) from public, anon, authenticated;
revoke all on function public.tarefas_srv_espera_ler() from public, anon, authenticated;
grant execute on function public.tarefas_srv_espera_guardar(bigint[]) to service_role;
grant execute on function public.tarefas_srv_espera_ler() to service_role;
