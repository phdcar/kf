-- Conferência de 16/12: alinha o repositório ao que está no banco (projeto jmaghjeoucunvidtqeke).
-- Conteúdo conforme as migrações tarefas_agenda_pendencia_carlos e
-- tarefas_adiar_volta_e_ajustes, mais a definição de tarefas_push (que não tinha SQL no repositório)
-- e os revokes das funções tarefas_srv_* (somente service_role). Conferir com pg_get_functiondef antes de aplicar.
-- Pode ser executado de novo sem efeito: tudo usa create or replace, drop if exists e revoke/grant.

-- 1. Campos de ajuste aceitos (agenda entra com a pendência do Carlos).
alter table tarefas.ajustes drop constraint if exists ajustes_campo_check;
alter table tarefas.ajustes add constraint ajustes_campo_check check (campo in ('nivel','m','agenda'));

-- 2. Versões antigas de tarefas_marcar saem; fica a versão com nota, modo e pendência.
drop function if exists public.tarefas_marcar(text, bigint, text, text);
drop function if exists public.tarefas_marcar(text, bigint, text, text, date);

drop function if exists public.tarefas_marcar(text, bigint, text, text, date, text);
create or replace function public.tarefas_marcar(p_chave text, p_id bigint, p_estado text, p_motivo text default null, p_volta date default null, p_nota text default null, p_modo text default null, p_pendencia boolean default false)
 returns jsonb language plpgsql security definer set search_path to ''
as $$
declare
  eu tarefas.pessoas;
  t tarefas.tarefas;
  m text := nullif(btrim(coalesce(p_motivo, '')), '');
  n text := nullif(btrim(coalesce(p_nota, '')), '');
begin
  eu := tarefas.quem(p_chave);
  if eu.id is null then raise exception 'acesso negado' using errcode = '28000'; end if;
  if p_estado not in ('aberta','feita','adiada') then raise exception 'estado inválido'; end if;
  if p_estado = 'adiada' and (m is null or length(m) < 3) then raise exception 'diga o motivo'; end if;
  update tarefas.tarefas x set
    estado = p_estado,
    marcado_em = case when p_estado = 'aberta' then null else now() end,
    marcado_por = case when p_estado = 'aberta' then null else eu.nome end,
    motivo = case when p_estado = 'adiada' then left(m, 200) else null end,
    volta = case when p_estado = 'adiada' then least(greatest(coalesce(p_volta, x.data + 1), x.data + 1), x.data + 60) else null end,
    nota = case when p_estado = 'adiada' then left(n, 500) else x.nota end
  where x.id = p_id and x.pessoa = eu.id
  returning * into t;
  if t.id is null then raise exception 'tarefa não encontrada'; end if;
  insert into tarefas.eventos (tarefa, quem, estado, motivo) values (t.id, eu.id, p_estado, t.motivo);
  if p_estado = 'adiada' and p_modo in ('reagendar','nota') then
    insert into tarefas.ajustes (tarefa, quem, campo, de, para, porque, pendencia, regra)
    values (t.id, eu.id, 'agenda', null,
      case when p_modo = 'nota' then 'nota: ' || coalesce(n, '') else 'reagendar:' || t.volta::text end,
      m, coalesce(p_pendencia, false), p_modo);
  end if;
  return tarefas.json_tarefa(t);
end $$;
grant execute on function public.tarefas_marcar(text, bigint, text, text, date, text, text, boolean) to anon, authenticated;

create or replace function public.tarefas_ajustar(p_chave text, p_id bigint, p_campo text, p_valor text, p_porque text, p_de text default null, p_pedir boolean default false)
 returns jsonb language plpgsql security definer set search_path to ''
as $$
declare
  eu tarefas.pessoas;
  t tarefas.tarefas;
  v text := btrim(coalesce(p_valor, ''));
  q text := btrim(coalesce(p_porque, ''));
  de text;
  ord constant text[] := array['agora','hoje','semana'];
  regra text;
begin
  eu := tarefas.quem(p_chave);
  if eu.id is null then raise exception 'acesso negado' using errcode = '28000'; end if;
  select * into t from tarefas.tarefas x where x.id = p_id and x.pessoa = eu.id;
  if t.id is null then raise exception 'tarefa não encontrada'; end if;
  if length(q) < 5 then raise exception 'diga o porquê'; end if;
  if p_campo = 'nivel' then
    if v not in ('agora','hoje','semana') then raise exception 'prioridade inválida'; end if;
  elsif p_campo = 'm' then
    if v = '' or length(v) > 2000 then raise exception 'mensagem inválida'; end if;
  else raise exception 'campo inválido'; end if;
  de := coalesce(tarefas.ajustes_vigentes(t.id)->>p_campo, t.dados->>p_campo, nullif(btrim(coalesce(p_de, '')), ''));
  if de is not distinct from v then raise exception 'nada mudou'; end if;
  regra := case
    when p_pedir then 'pediu para você avaliar'
    when p_campo = 'nivel' and array_position(ord, v) > coalesce(array_position(ord, de), 2) then 'baixou a prioridade'
    when p_campo = 'm' and v ~* '(r\$|[0-9]+ ?mil|valor|pre[cç]o|desconto|parcel|promo|garant|prometo|gr[aá]tis|de gra[cç]a|cortesia|brinde|reembols|devolu)' then 'mensagem fala de valor ou promessa'
  end;
  insert into tarefas.ajustes (tarefa, quem, campo, de, para, porque, pendencia, regra)
  values (t.id, eu.id, p_campo, left(de, 2000), left(v, 2000), left(q, 500), regra is not null, regra);
  return tarefas.json_tarefa(t);
end $$;
grant execute on function public.tarefas_ajustar(text, bigint, text, text, text, text, boolean) to anon, authenticated;

-- 3. tarefas_push: inscrição de lembretes no aparelho (texto igual ao do banco em 16/12).
create or replace function public.tarefas_push(p_chave text, p_sub jsonb, p_ativo boolean default true)
 returns jsonb language plpgsql security definer set search_path to ''
as $$
declare eu tarefas.pessoas; ep text := p_sub->>'endpoint';
begin
  eu := tarefas.quem(p_chave);
  if eu.id is null then raise exception 'acesso negado' using errcode = '28000'; end if;
  if ep is null or ep !~ '^https://' or length(ep) > 1000 then raise exception 'inscrição inválida'; end if;
  if p_ativo then
    insert into tarefas.push(endpoint, pessoa, sub) values (ep, eu.id, p_sub)
    on conflict (endpoint) do update set pessoa = excluded.pessoa, sub = excluded.sub, em = now();
  else
    delete from tarefas.push where endpoint = ep and pessoa = eu.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.tarefas_push(text, jsonb, boolean) from public;
grant execute on function public.tarefas_push(text, jsonb, boolean) to anon, authenticated;

-- 4. Funções tarefas_srv_* só para service_role (usadas pela Edge Function kf-tarefas e pelo cron).
revoke all on function public.tarefas_srv_push(text) from public, anon, authenticated;
revoke all on function public.tarefas_srv_push_apagar(text, text) from public, anon, authenticated;
revoke all on function public.tarefas_srv_quem(text) from public, anon, authenticated;
revoke all on function public.tarefas_srv_cache(text, jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_srv_ia(text) from public, anon, authenticated;
revoke all on function public.tarefas_srv_vapid(text, text) from public, anon, authenticated;
revoke all on function public.tarefas_srv_kommo_candidatas() from public, anon, authenticated;
revoke all on function public.tarefas_srv_kommo_feito(jsonb) from public, anon, authenticated;
grant execute on function public.tarefas_srv_push(text) to service_role;
grant execute on function public.tarefas_srv_push_apagar(text, text) to service_role;
grant execute on function public.tarefas_srv_quem(text) to service_role;
grant execute on function public.tarefas_srv_cache(text, jsonb) to service_role;
grant execute on function public.tarefas_srv_ia(text) to service_role;
grant execute on function public.tarefas_srv_vapid(text, text) to service_role;
grant execute on function public.tarefas_srv_kommo_candidatas() to service_role;
grant execute on function public.tarefas_srv_kommo_feito(jsonb) to service_role;
