-- "Já conversamos" (Carlos, 22/12): a equipe marca que já falou com a paciente que aparece em Esperando.
-- A paciente sai da espera; se ela escrever de novo depois da marcação, volta para Esperando sozinha.
-- Escrita só pela função kf-tarefas (service_role). Nada muda no Kommo. NÃO aplicar sem OK do Carlos.

create table if not exists tarefas.ja_conversamos (
  lead bigint primary key,            -- id do lead no Kommo
  marcado_em timestamptz not null default now(),
  marcado_por text not null default '',
  nota text not null default ''
);
alter table tarefas.ja_conversamos enable row level security;  -- sem políticas: só service_role acessa

-- Marca (ou remarca) o lead. p_quem é o id de quem marcou, como em tarefas_srv_quem.
create or replace function public.tarefas_srv_ja_conversamos_marcar(p_lead bigint, p_quem text, p_nota text default '')
returns void language sql volatile security definer set search_path = '' as $$
  insert into tarefas.ja_conversamos (lead, marcado_em, marcado_por, nota)
  values (p_lead, now(), coalesce(p_quem, ''), coalesce(p_nota, ''))
  on conflict (lead) do update set marcado_em = excluded.marcado_em, marcado_por = excluded.marcado_por, nota = excluded.nota;
$$;

-- Lista para a função: [{ "lead": 123, "em": "2026-12-22T13:00:00Z" }]
create or replace function public.tarefas_srv_ja_conversamos_lista()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('lead', j.lead, 'em', j.marcado_em)), '[]'::jsonb)
  from tarefas.ja_conversamos j
  where j.marcado_em > now() - interval '3 days';
$$;

revoke all on function public.tarefas_srv_ja_conversamos_marcar(bigint, text, text) from public, anon, authenticated;
revoke all on function public.tarefas_srv_ja_conversamos_lista() from public, anon, authenticated;
grant execute on function public.tarefas_srv_ja_conversamos_marcar(bigint, text, text) to service_role;
grant execute on function public.tarefas_srv_ja_conversamos_lista() to service_role;
