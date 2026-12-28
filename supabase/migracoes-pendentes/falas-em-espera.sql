-- Falas na lista de espera (28/12, Carlos: ao abrir o app, a equipe já vê o que a pessoa disse).
-- Acrescenta a hora e o lado da mensagem ao cache de texto (cache-conversas-texto.sql) e a leitura das falas.
-- Depende de cache-conversas-texto.sql. NÃO aplicar sem OK do Carlos, pelo chat do projeto.

alter table public.tarefas_srv_conversas add column if not exists em_msg bigint;      -- hora da mensagem (segundos desde a época)
alter table public.tarefas_srv_conversas add column if not exists interna boolean not null default false;  -- resposta de quem da equipe
alter table public.tarefas_srv_conversas add column if not exists tipo text not null default 'text';      -- tipo do Kommo (text, voice, audio...)
create index if not exists tarefas_srv_conversas_talk_idx on public.tarefas_srv_conversas (talk_id, em_msg);

-- Falas das conversas pedidas, dos últimos 7 dias. Só a função (chave de serviço) lê.
create or replace function public.tarefas_srv_falas(p_talks bigint[], p_limite int default 5000)
returns table (talk_id bigint, msg_id text, quem text, texto text, transcrito boolean, em_msg bigint, interna boolean, tipo text)
language sql stable security definer set search_path = '' as $$
  select c.talk_id, c.msg_id, c.quem, c.texto, c.transcrito, c.em_msg, c.interna, c.tipo
  from public.tarefas_srv_conversas c
  where c.talk_id = any(p_talks) and c.criado_em > now() - interval '7 days'
  order by c.talk_id, c.em_msg
  limit greatest(p_limite, 1);
$$;
revoke all on function public.tarefas_srv_falas(bigint[], int) from public, anon, authenticated;
grant execute on function public.tarefas_srv_falas(bigint[], int) to service_role;
