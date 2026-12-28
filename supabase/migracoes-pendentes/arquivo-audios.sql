-- Aplicada em 28/12 (Carlos escolheu "Ligar, com os últimos 30 dias"). Arquivo dos áudios de voz por 1 ano, como vêm, com a transcrição (28/12).
-- Bucket privado audios-kf (sem link público; acesso só pelo servidor). Esta tabela guarda caminho, texto e data da mensagem. Nunca link, nome, telefone ou CPF.
-- Fila: a voz entra aqui quando a passada vê a mensagem; o trabalho de arquivar roda depois das leituras, com tempo limitado, e tira o item da fila só quando o arquivo e o texto estão guardados (ou quando desiste com motivo).
-- Descarte e apagar conversa: listam, apagam no Storage e só então tiram as linhas. Conversa apagada fica na lista de excluídas e não é mais lida pela aquecer.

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
alter table public.tarefas_srv_audios enable row level security;
revoke all on public.tarefas_srv_audios from anon, authenticated;
grant select, insert, update, delete on public.tarefas_srv_audios to service_role;

create table if not exists public.tarefas_srv_arquivo_fila (
  msg_id text primary key,
  talk_id bigint not null,
  criado bigint not null,
  tentativas integer not null default 0,
  motivo text,
  visto timestamptz not null default now()
);
create index if not exists tarefas_srv_arquivo_fila_talk on public.tarefas_srv_arquivo_fila (talk_id);
alter table public.tarefas_srv_arquivo_fila enable row level security;
revoke all on public.tarefas_srv_arquivo_fila from anon, authenticated;
grant select, insert, update, delete on public.tarefas_srv_arquivo_fila to service_role;

create table if not exists public.tarefas_srv_conversas_excluidas (
  talk_id bigint primary key,
  apagada timestamptz not null default now()
);
alter table public.tarefas_srv_conversas_excluidas enable row level security;
revoke all on public.tarefas_srv_conversas_excluidas from anon, authenticated;
grant select, insert, update, delete on public.tarefas_srv_conversas_excluidas to service_role;

-- Põe na fila (ignora o que já está arquivado, na fila ou excluído). p_itens: [{msg_id, talk_id, criado}]
create or replace function public.tarefas_srv_arquivo_enfileirar(p_itens jsonb)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare total integer;
begin
  insert into public.tarefas_srv_arquivo_fila (msg_id, talk_id, criado)
  select i->>'msg_id', (i->>'talk_id')::bigint, (i->>'criado')::bigint
  from jsonb_array_elements(p_itens) i
  where not exists (select 1 from public.tarefas_srv_audios a where a.msg_id = i->>'msg_id')
    and not exists (select 1 from public.tarefas_srv_conversas_excluidas x where x.talk_id = (i->>'talk_id')::bigint)
  on conflict (msg_id) do nothing;
  get diagnostics total = row_count;
  return total;
end $$;

-- Espera antes da próxima tentativa, em minutos, conforme as tentativas já feitas: 5 min, 1 h, 6 h, 24 h, 72 h.
create or replace function public.tarefas_srv_espera_minutos(p_tentativas integer)
returns integer language sql immutable set search_path = '' as $$
  select case when p_tentativas <= 1 then 5 when p_tentativas = 2 then 60 when p_tentativas = 3 then 360 when p_tentativas = 4 then 1440 else 4320 end;
$$;

-- Próximos da fila (mais antigos primeiro), que ainda não desistiram e já passaram da espera.
create or replace function public.tarefas_srv_arquivo_proximos(p_limite integer default 10)
returns table (msg_id text, talk_id bigint, criado bigint, tentativas integer)
language sql stable security definer set search_path = '' as $$
  select f.msg_id, f.talk_id, f.criado, f.tentativas from public.tarefas_srv_arquivo_fila f
  where f.motivo is null
    and (f.tentativas = 0 or f.visto + make_interval(mins => public.tarefas_srv_espera_minutos(f.tentativas)) <= now())
  order by f.criado asc limit greatest(p_limite, 1);
$$;

-- Falha de um item: conta a tentativa e marca a hora (a próxima espera começa daí); com 5 desiste (motivo fica na linha, sem link).
create or replace function public.tarefas_srv_arquivo_falhou(p_msg_id text, p_motivo text)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  update public.tarefas_srv_arquivo_fila
  set tentativas = tentativas + 1, visto = now(),
      motivo = case when tentativas + 1 >= 5 then left(coalesce(p_motivo, 'falhou'), 120) else null end
  where msg_id = p_msg_id
  returning tentativas into n;
  return coalesce(n, 0);
end $$;

-- Arquivou (com o texto, se houver): guarda a linha e tira da fila.
create or replace function public.tarefas_srv_arquivo_concluir(p_msg_id text, p_talk bigint, p_caminho text, p_texto text, p_criado bigint)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  insert into public.tarefas_srv_audios (msg_id, talk_id, caminho, texto, criado)
  values (p_msg_id, p_talk, p_caminho, nullif(p_texto, ''), to_timestamp(p_criado))
  on conflict (msg_id) do update set texto = coalesce(public.tarefas_srv_audios.texto, excluded.texto);
  delete from public.tarefas_srv_arquivo_fila where msg_id = p_msg_id;
end $$;

-- Completa o texto das linhas arquivadas sem texto, a partir do cache (7 dias). Roda a cada passada; não depende de mensagem nova.
create or replace function public.tarefas_srv_audios_completar_texto()
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare total integer;
begin
  update public.tarefas_srv_audios a set texto = c.texto
  from public.tarefas_srv_conversas c
  where c.talk_id = a.talk_id and c.msg_id = a.msg_id and a.texto is null and c.texto is not null and c.texto <> '';
  get diagnostics total = row_count;
  return total;
end $$;

-- Já arquivados desta lista de mensagens.
create or replace function public.tarefas_srv_audios_existentes(p_ids text[])
returns setof text language sql stable security definer set search_path = '' as $$
  select msg_id from public.tarefas_srv_audios where msg_id = any(p_ids);
$$;

-- Caminhos de uma conversa. Não apaga nada.
create or replace function public.tarefas_srv_audios_da_conversa(p_talk bigint)
returns table (msg_id text, caminho text) language sql stable security definer set search_path = '' as $$
  select a.msg_id, a.caminho from public.tarefas_srv_audios a where a.talk_id = p_talk;
$$;

-- Caminhos com mais de p_dias pela data da mensagem. Não apaga nada.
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

-- Põe a conversa como excluída e apaga o cache de texto e a fila dela. Chamar ANTES de apagar os áudios: assim nada mais entra enquanto o Storage é limpo.
create or replace function public.tarefas_srv_conversa_excluir(p_talk bigint)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare total integer;
begin
  insert into public.tarefas_srv_conversas_excluidas (talk_id) values (p_talk) on conflict (talk_id) do nothing;
  delete from public.tarefas_srv_arquivo_fila where talk_id = p_talk;
  delete from public.tarefas_srv_conversas where talk_id = p_talk;
  get diagnostics total = row_count;
  return total;
end $$;

-- Conversas excluídas (a aquecer e o arquivo não as tocam).
create or replace function public.tarefas_srv_conversas_excluidas_lista()
returns setof bigint language sql stable security definer set search_path = '' as $$
  select talk_id from public.tarefas_srv_conversas_excluidas;
$$;

revoke all on function public.tarefas_srv_arquivo_enfileirar(jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_srv_arquivo_proximos(integer) from public, anon, authenticated;
revoke all on function public.tarefas_srv_arquivo_falhou(text, text) from public, anon, authenticated;
revoke all on function public.tarefas_srv_arquivo_concluir(text, bigint, text, text, bigint) from public, anon, authenticated;
revoke all on function public.tarefas_srv_audios_completar_texto() from public, anon, authenticated;
revoke all on function public.tarefas_srv_audios_existentes(text[]) from public, anon, authenticated;
revoke all on function public.tarefas_srv_audios_da_conversa(bigint) from public, anon, authenticated;
revoke all on function public.tarefas_srv_audios_vencidos(int) from public, anon, authenticated;
revoke all on function public.tarefas_srv_audios_remover(text[]) from public, anon, authenticated;
revoke all on function public.tarefas_srv_conversa_excluir(bigint) from public, anon, authenticated;
revoke all on function public.tarefas_srv_conversas_excluidas_lista() from public, anon, authenticated;
grant execute on function public.tarefas_srv_arquivo_enfileirar(jsonb) to service_role;
grant execute on function public.tarefas_srv_arquivo_proximos(integer) to service_role;
grant execute on function public.tarefas_srv_arquivo_falhou(text, text) to service_role;
grant execute on function public.tarefas_srv_arquivo_concluir(text, bigint, text, text, bigint) to service_role;
grant execute on function public.tarefas_srv_audios_completar_texto() to service_role;
grant execute on function public.tarefas_srv_audios_existentes(text[]) to service_role;
grant execute on function public.tarefas_srv_audios_da_conversa(bigint) to service_role;
grant execute on function public.tarefas_srv_audios_vencidos(int) to service_role;
grant execute on function public.tarefas_srv_audios_remover(text[]) to service_role;
grant execute on function public.tarefas_srv_conversa_excluir(bigint) to service_role;
grant execute on function public.tarefas_srv_conversas_excluidas_lista() to service_role;

-- Texto da transcrição (depois de a Storage ter o áudio). p_texto vazio conta uma tentativa sem texto; com 5 para de tentar.
alter table public.tarefas_srv_audios add column if not exists tentativas_texto integer not null default 0;
alter table public.tarefas_srv_audios add column if not exists visto_texto timestamptz;

create or replace function public.tarefas_srv_audios_sem_texto(p_limite integer default 10)
returns table (msg_id text, talk_id bigint, caminho text)
language sql stable security definer set search_path = '' as $$
  select a.msg_id, a.talk_id, a.caminho from public.tarefas_srv_audios a
  where a.texto is null and a.tentativas_texto < 5
    and (a.visto_texto is null or a.visto_texto + make_interval(mins => public.tarefas_srv_espera_minutos(a.tentativas_texto)) <= now())
  order by a.criado asc limit greatest(p_limite, 1);
$$;

create or replace function public.tarefas_srv_audios_texto(p_msg_id text, p_texto text)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare n integer;
begin
  if nullif(p_texto, '') is null then
    update public.tarefas_srv_audios set tentativas_texto = tentativas_texto + 1, visto_texto = now() where msg_id = p_msg_id returning tentativas_texto into n;
  else
    update public.tarefas_srv_audios set texto = p_texto where msg_id = p_msg_id returning tentativas_texto into n;
  end if;
  return coalesce(n, 0);
end $$;

-- Desiste de um item da fila com motivo, de uma vez (ex.: áudio acima do limite).
create or replace function public.tarefas_srv_arquivo_desistir(p_msg_id text, p_motivo text)
returns void language sql volatile security definer set search_path = '' as $$
  update public.tarefas_srv_arquivo_fila set motivo = left(coalesce(p_motivo, 'desistiu'), 120), visto = now() where msg_id = p_msg_id;
$$;

revoke all on function public.tarefas_srv_audios_sem_texto(integer) from public, anon, authenticated;
revoke all on function public.tarefas_srv_audios_texto(text, text) from public, anon, authenticated;
revoke all on function public.tarefas_srv_arquivo_desistir(text, text) from public, anon, authenticated;
grant execute on function public.tarefas_srv_audios_sem_texto(integer) to service_role;
grant execute on function public.tarefas_srv_audios_texto(text, text) to service_role;
grant execute on function public.tarefas_srv_arquivo_desistir(text, text) to service_role;

-- Conversa excluída não volta ao cache, por nenhum caminho (aquecer, ficha, IA): o banco recusa a gravação.
create or replace function public.tarefas_srv_conversas_barrar_excluida()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.tarefas_srv_conversas_excluidas x where x.talk_id = new.talk_id) then
    return null;  -- não grava
  end if;
  return new;
end $$;
drop trigger if exists tarefas_srv_conversas_barrar_excluida on public.tarefas_srv_conversas;
create trigger tarefas_srv_conversas_barrar_excluida before insert or update on public.tarefas_srv_conversas
  for each row execute function public.tarefas_srv_conversas_barrar_excluida();

-- Descarte diário de áudios com mais de 1 ano, às 06:30 UTC (03:30 de Brasília). Mesmo formato das outras rotinas (segredo em tarefas.config, chave 'cron').
select cron.schedule('descartar-audios', '30 6 * * *', $c$ select net.http_post(url := 'https://jmaghjeoucunvidtqeke.supabase.co/functions/v1/kf-tarefas', headers := jsonb_build_object('Content-Type', 'application/json', 'x-kf-cron', (select v from tarefas.config where k = 'cron')), body := '{"acao":"descartar_audios"}'::jsonb) $c$);
