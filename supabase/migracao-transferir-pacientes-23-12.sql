-- Transferir paciente de qualquer ficha (Carlos, 23/12): a paciente sai da fila de uma colega e entra na da outra,
-- inclusive quando não há tarefa no plano do dia (Esperando, pendências do Kommo, avisos).
-- A escolha manual vale sobre o dono calculado pelo Kommo. Nada é gravado no Kommo nem no Faccia.
-- Guarda só: chave (número do lead ou nome normalizado), para quem, de quem (se já havia troca), quem fez, porquê e hora.
-- Pode rodar de novo sem erro.

create table if not exists tarefas.donos (
  chave text primary key,                       -- 'L' + número do lead, ou 'N' + nome normalizado (sem lead)
  para text not null references tarefas.pessoas(id),
  de text references tarefas.pessoas(id),       -- quem tinha antes, se a troca foi manual
  quem text not null references tarefas.pessoas(id),
  porque text not null check (length(porque) between 5 and 500),
  em timestamptz not null default now()
);
revoke all on tarefas.donos from public, anon, authenticated;

-- quem transfere: a equipe (Renata, Deise, Isis) ou o Carlos. Só muda a fila; não toca em tarefa do plano
create or replace function public.transferir_paciente(p_chave text, p_lead text, p_chave_nome text, p_para text, p_de text, p_porque text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  eu tarefas.pessoas;
  para tarefas.pessoas;
  k text;
  q text := btrim(coalesce(p_porque, ''));
  antes text;
begin
  eu := tarefas.quem(p_chave);
  if eu.id is null then raise exception 'acesso negado' using errcode = '28000'; end if;
  if length(q) < 5 then raise exception 'diga o porquê'; end if;
  select * into para from tarefas.pessoas p where p.id = p_para and p.ativo and p.papel = 'equipe';
  if para.id is null then raise exception 'destino inválido'; end if;
  if nullif(btrim(coalesce(p_lead, '')), '') is not null then k := 'L' || btrim(p_lead);
  elsif length(btrim(coalesce(p_chave_nome, ''))) >= 3 then k := 'N' || btrim(p_chave_nome);
  else raise exception 'paciente sem identificação'; end if;
  select d.para into antes from tarefas.donos d where d.chave = k;
  if antes = para.id then raise exception 'já está com ela'; end if;
  insert into tarefas.donos (chave, para, de, quem, porque, em)
  values (k, para.id, coalesce(antes, nullif(p_de, '')), eu.id, left(q, 500), now())
  on conflict (chave) do update set para = excluded.para, de = excluded.de, quem = excluded.quem,
    porque = excluded.porque, em = excluded.em;
  return jsonb_build_object('chave', k, 'para', para.id, 'de', coalesce(antes, nullif(p_de, '')), 'quem', eu.nome, 'porque', left(q, 500));
end $$;
revoke all on function public.transferir_paciente(text, text, text, text, text, text) from public;
grant execute on function public.transferir_paciente(text, text, text, text, text, text) to anon, authenticated;

-- lida só pela função kf-tarefas (service_role): mapa chave -> troca manual, para aplicar sobre o dono do Kommo
create or replace function public.tarefas_srv_donos() returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_object_agg(d.chave, jsonb_build_object('para', d.para, 'de', d.de, 'quem', q.nome, 'porque', d.porque, 'em', d.em)), '{}'::jsonb)
  from tarefas.donos d join tarefas.pessoas q on q.id = d.quem
$$;
revoke all on function public.tarefas_srv_donos() from public, anon, authenticated;
grant execute on function public.tarefas_srv_donos() to service_role;
