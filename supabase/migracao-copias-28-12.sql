-- "Aprender com o que foi enviado" (Carlos, 28/12): cada cópia de sugestão grava lead, tela, tipo da ideia,
-- situação (rótulo fechado), origem (casa, tráfego, bio), abordagem escolhida e posição, o texto copiado
-- (sem nomes, telefone, CPF nem números longos), a versão do app e quem copiou. Nada disso sai para a equipe.
-- Área restrita: RLS ligado, sem políticas; só service_role acessa.
-- Descarte: 180 dias, agendado todo dia às 03:30 (pg_cron), se a extensão estiver disponível no projeto.
-- Aprovado pelo Carlos em 28/12 (leitura do Ok dele, conforme descrito no cartão).

create table if not exists tarefas.copias (
  id bigserial primary key,
  lead bigint not null,                  -- id do lead no Kommo
  quem text not null default '',         -- quem copiou (nome da equipe)
  tela text not null,                    -- gancho | ficha | proxima | confirmar | pergunta | caminho | tarefa | lista | copia
  ideia text not null,                   -- ia | modelo
  situacao text not null default '',     -- rótulo fechado: espera_janela_aberta, espera_janela_fechada, espera, ficha, proxima, ...
  origem text not null default '',       -- casa | trafego | bio | vazio
  abordagem text not null default '',    -- nome da abordagem escolhida (lista fixa do aplicativo)
  posicao smallint not null default -1,  -- posição da abordagem na lista (-1 se não havia)
  texto text not null default '',        -- sugestão copiada, sem nomes, telefone, CPF nem números longos
  regras integer not null default 0,     -- versão do app no momento da cópia
  em timestamptz not null default now(),
  resultado text                         -- reservado ao cruzamento: usada | editada | nao_usada (vazio por enquanto)
);
create index if not exists copias_lead_em on tarefas.copias (lead, em);
alter table tarefas.copias enable row level security;

drop function if exists public.tarefas_srv_copia_registrar(bigint, text, text, text, text, text, text, integer);
create or replace function public.tarefas_srv_copia_registrar(p_lead bigint, p_quem text, p_tela text, p_ideia text,
  p_situacao text, p_origem text, p_abordagem text, p_posicao integer, p_texto text, p_regras integer)
returns void language sql volatile security definer set search_path = '' as $$
  insert into tarefas.copias (lead, quem, tela, ideia, situacao, origem, abordagem, posicao, texto, regras, em)
  values (p_lead, coalesce(p_quem, ''), p_tela, p_ideia, coalesce(p_situacao, ''), coalesce(p_origem, ''),
          coalesce(p_abordagem, ''), coalesce(p_posicao, -1), coalesce(p_texto, ''), coalesce(p_regras, 0), now());
$$;

-- Descarte: apaga cópias mais antigas que p_dias.
create or replace function public.tarefas_srv_copias_descartar(p_dias int default 180)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare apagadas integer;
begin
  delete from tarefas.copias where em < now() - make_interval(days => p_dias);
  get diagnostics apagadas = row_count;
  return apagadas;
end;
$$;

revoke all on function public.tarefas_srv_copia_registrar(bigint, text, text, text, text, text, text, integer, text, integer) from public, anon, authenticated;
revoke all on function public.tarefas_srv_copias_descartar(int) from public, anon, authenticated;
grant execute on function public.tarefas_srv_copia_registrar(bigint, text, text, text, text, text, text, integer, text, integer) to service_role;
grant execute on function public.tarefas_srv_copias_descartar(int) to service_role;

-- Agendamento do descarte (180 dias, todo dia às 03:30). Se o pg_cron não existir no projeto, avisa e não agenda.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('copias-descarte-diario', '30 3 * * *', $c$select public.tarefas_srv_copias_descartar(180)$c$);
  else
    raise notice 'pg_cron indisponível: o descarte das cópias NÃO foi agendado';
  end if;
end $$;
