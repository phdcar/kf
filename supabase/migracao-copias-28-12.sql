-- "Aprender com o que foi enviado" (Carlos, 28/12): cada toque em "Copiar e abrir no Kommo" grava
-- lead, tela, tipo da ideia (ia ou modelo), quem copiou e a hora. NÃO guarda o texto copiado.
-- Escrita só pela função kf-tarefas (service_role). Números só na aba do Carlos.
-- NÃO aplicar sem OK do Carlos. Prazo de descarte: proposto 90 dias, a confirmar com ele.
-- A função de descarte abaixo NÃO é agendada: só roda quando o Carlos aprovar.

create table if not exists tarefas.copias (
  id bigserial primary key,
  lead bigint not null,                  -- id do lead no Kommo
  quem text not null default '',         -- quem copiou (nome da equipe, não dado de paciente)
  tela text not null,                    -- gancho | ficha | proxima | confirmar
  ideia text not null,                   -- ia | modelo
  em timestamptz not null default now(),
  resultado text                         -- reservado ao cruzamento: usada | editada | nao_usada (vazio por enquanto)
);
create index if not exists copias_lead_em on tarefas.copias (lead, em);
alter table tarefas.copias enable row level security;  -- sem políticas: só service_role acessa

create or replace function public.tarefas_srv_copia_registrar(p_lead bigint, p_quem text, p_tela text, p_ideia text)
returns void language sql volatile security definer set search_path = '' as $$
  insert into tarefas.copias (lead, quem, tela, ideia, em)
  values (p_lead, coalesce(p_quem, ''), p_tela, p_ideia, now());
$$;

-- Descarte: apaga cópias mais antigas que p_dias. Não agendar sem OK do Carlos.
create or replace function public.tarefas_srv_copias_descartar(p_dias int default 90)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare apagadas integer;
begin
  delete from tarefas.copias where em < now() - make_interval(days => p_dias);
  get diagnostics apagadas = row_count;
  return apagadas;
end;
$$;

revoke all on function public.tarefas_srv_copia_registrar(bigint, text, text, text) from public, anon, authenticated;
revoke all on function public.tarefas_srv_copias_descartar(int) from public, anon, authenticated;
grant execute on function public.tarefas_srv_copia_registrar(bigint, text, text, text) to service_role;
grant execute on function public.tarefas_srv_copias_descartar(int) to service_role;
