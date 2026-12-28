-- "Aprender com o que foi enviado" (Carlos, 28/12): cada cópia de sugestão grava lead, tela, tipo da ideia,
-- situação, origem (casa, tráfego, bio), o texto copiado (sem nomes, telefone, CPF nem números longos),
-- a versão do app e quem copiou. Nada disso sai para a equipe.
-- Área restrita: RLS ligado, sem políticas; só service_role acessa.
-- NÃO aplicar sem OK do Carlos.
-- Prazo de descarte: proposto 180 dias (cobre a espera entre a sugestão e a consulta e o primeiro pagamento; não medi esse intervalo no Faccia ainda). A confirmar.
-- A função de descarte abaixo NÃO é agendada: só roda quando o Carlos aprovar.

create table if not exists tarefas.copias (
  id bigserial primary key,
  lead bigint not null,                  -- id do lead no Kommo
  quem text not null default '',         -- quem copiou (nome da equipe)
  tela text not null,                    -- gancho | ficha | proxima | confirmar | pergunta | caminho | tarefa | lista | copia
  ideia text not null,                   -- ia | modelo
  situacao text not null default '',     -- situação que a equipe via no momento (rótulo do aplicativo)
  origem text not null default '',       -- casa | trafego | bio | vazio
  texto text not null default '',        -- sugestão copiada, sem nomes, telefone, CPF nem números longos
  regras integer not null default 0,     -- versão do app no momento da cópia
  em timestamptz not null default now(),
  resultado text                         -- reservado ao cruzamento: usada | editada | nao_usada (vazio por enquanto)
);
create index if not exists copias_lead_em on tarefas.copias (lead, em);
alter table tarefas.copias enable row level security;

create or replace function public.tarefas_srv_copia_registrar(p_lead bigint, p_quem text, p_tela text, p_ideia text,
  p_situacao text, p_origem text, p_texto text, p_regras integer)
returns void language sql volatile security definer set search_path = '' as $$
  insert into tarefas.copias (lead, quem, tela, ideia, situacao, origem, texto, regras, em)
  values (p_lead, coalesce(p_quem, ''), p_tela, p_ideia, coalesce(p_situacao, ''), coalesce(p_origem, ''),
          coalesce(p_texto, ''), coalesce(p_regras, 0), now());
$$;

-- Descarte: apaga cópias mais antigas que p_dias. Não agendar sem OK do Carlos.
create or replace function public.tarefas_srv_copias_descartar(p_dias int default 180)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare apagadas integer;
begin
  delete from tarefas.copias where em < now() - make_interval(days => p_dias);
  get diagnostics apagadas = row_count;
  return apagadas;
end;
$$;

revoke all on function public.tarefas_srv_copia_registrar(bigint, text, text, text, text, text, text, integer) from public, anon, authenticated;
revoke all on function public.tarefas_srv_copias_descartar(int) from public, anon, authenticated;
grant execute on function public.tarefas_srv_copia_registrar(bigint, text, text, text, text, text, text, integer) to service_role;
grant execute on function public.tarefas_srv_copias_descartar(int) to service_role;
