-- NÃO APLICAR sem o OK do Carlos (pelo chat do projeto). Arquivo dos áudios de voz por 1 ano, como vêm, com a transcrição (28/12, Carlos escolheu "Como vêm, com o texto").
-- Os áudios ficam no bucket privado audios-kf (sem link público, acesso só pelo servidor). Esta tabela guarda o caminho, o texto e a data da mensagem.
-- Caminho do arquivo: data (Brasília), conversa e id da mensagem. Nunca nome, telefone ou CPF.
-- Descarte e apagar tudo de uma conversa: primeiro listam os caminhos; quem chama apaga no Storage; só depois a linha sai daqui (tarefas_srv_audios_remover).

insert into storage.buckets (id, name, public) values ('audios-kf', 'audios-kf', false) on conflict (id) do nothing;

create table if not exists public.tarefas_srv_audios (
  msg_id text primary key,
  talk_id bigint not null,
  caminho text not null,
  texto text,
  criado timestamptz not null,
  arquivado timestamptz not null default now()
);
create index if not exists tarefas_srv_audios_talk on public.tarefas_srv_audios (talk_id);
create index if not exists tarefas_srv_audios_criado on public.tarefas_srv_audios (criado);
alter table public.tarefas_srv_audios enable row level security;  -- sem políticas: só service_role
revoke all on public.tarefas_srv_audios from anon, authenticated;
grant select, insert, update, delete on public.tarefas_srv_audios to service_role;

-- Guarda uma linha (não duplica: a mesma mensagem não entra duas vezes).
create or replace function public.tarefas_srv_audios_guardar(p_msg_id text, p_talk bigint, p_caminho text, p_texto text, p_criado bigint)
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.tarefas_srv_audios (msg_id, talk_id, caminho, texto, criado)
  values (p_msg_id, p_talk, p_caminho, nullif(p_texto, ''), to_timestamp(p_criado))
  on conflict (msg_id) do update set texto = coalesce(public.tarefas_srv_audios.texto, excluded.texto);
$$;

-- Quais mensagens já estão arquivadas.
create or replace function public.tarefas_srv_audios_existentes(p_ids text[])
returns setof text language sql stable security definer set search_path = '' as $$
  select msg_id from public.tarefas_srv_audios where msg_id = any(p_ids);
$$;

-- Caminhos de uma conversa (para apagar no Storage). Não apaga nada.
create or replace function public.tarefas_srv_audios_da_conversa(p_talk bigint)
returns table (msg_id text, caminho text) language sql stable security definer set search_path = '' as $$
  select a.msg_id, a.caminho from public.tarefas_srv_audios a where a.talk_id = p_talk;
$$;

-- Caminhos com mais de p_dias (criados pela data da mensagem). Não apaga nada.
create or replace function public.tarefas_srv_audios_vencidos(p_dias int default 365)
returns table (msg_id text, caminho text) language sql stable security definer set search_path = '' as $$
  select a.msg_id, a.caminho from public.tarefas_srv_audios a
  where a.criado < now() - make_interval(days => greatest(p_dias, 1));
$$;

-- Tira as linhas depois que o Storage confirmou a remoção.
create or replace function public.tarefas_srv_audios_remover(p_msg_ids text[])
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare total integer;
begin
  delete from public.tarefas_srv_audios where msg_id = any(p_msg_ids);
  get diagnostics total = row_count;
  return total;
end $$;

-- Apaga o texto transcrito da conversa no cache (7 dias). Use depois de os áudios saírem do Storage.
create or replace function public.tarefas_srv_conversas_apagar(p_talk bigint)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare total integer;
begin
  delete from public.tarefas_srv_conversas where talk_id = p_talk;
  get diagnostics total = row_count;
  return total;
end $$;

revoke all on function public.tarefas_srv_audios_guardar(text, bigint, text, text, bigint) from public, anon, authenticated;
revoke all on function public.tarefas_srv_audios_existentes(text[]) from public, anon, authenticated;
revoke all on function public.tarefas_srv_audios_da_conversa(bigint) from public, anon, authenticated;
revoke all on function public.tarefas_srv_audios_vencidos(int) from public, anon, authenticated;
revoke all on function public.tarefas_srv_audios_remover(text[]) from public, anon, authenticated;
revoke all on function public.tarefas_srv_conversas_apagar(bigint) from public, anon, authenticated;
grant execute on function public.tarefas_srv_audios_guardar(text, bigint, text, text, bigint) to service_role;
grant execute on function public.tarefas_srv_audios_existentes(text[]) to service_role;
grant execute on function public.tarefas_srv_audios_da_conversa(bigint) to service_role;
grant execute on function public.tarefas_srv_audios_vencidos(int) to service_role;
grant execute on function public.tarefas_srv_audios_remover(text[]) to service_role;
grant execute on function public.tarefas_srv_conversas_apagar(bigint) to service_role;
