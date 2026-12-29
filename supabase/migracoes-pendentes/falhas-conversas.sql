-- Aplicada em 28/12 (Carlos escolheu "Ligar, com os últimos 30 dias"). Falhas de leitura por conversa na rotina aquecer (28/12).
-- Depende de aquecer-conversas.sql. Sem esta tabela, a função kf-tarefas nunca desiste de uma conversa (comportamento de antes).

create table if not exists public.tarefas_srv_falhas (
  talk_id bigint primary key,
  n integer not null default 0,
  visto timestamptz not null default now()
);
alter table public.tarefas_srv_falhas enable row level security;  -- sem políticas: só service_role, via a função abaixo
revoke all on public.tarefas_srv_falhas from anon, authenticated;
grant select, insert, update, delete on public.tarefas_srv_falhas to service_role;  -- tabela nova precisa de grant explícito neste banco

-- Conta uma falha seguida da conversa (devolve o total), ou zera quando a leitura deu certo (p_zerar = true, devolve 0).
create or replace function public.tarefas_srv_falhas_registrar(p_talk bigint, p_zerar boolean default false)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare total integer;
begin
  if p_zerar then
    delete from public.tarefas_srv_falhas where talk_id = p_talk;
    return 0;
  end if;
  insert into public.tarefas_srv_falhas as f (talk_id, n, visto) values (p_talk, 1, now())
  on conflict (talk_id) do update set n = f.n + 1, visto = now()
  returning n into total;
  return total;
end $$;
revoke all on function public.tarefas_srv_falhas_registrar(bigint, boolean) from public, anon, authenticated;
grant execute on function public.tarefas_srv_falhas_registrar(bigint, boolean) to service_role;
