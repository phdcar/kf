-- Cache de texto das conversas (28/12, pedido do Carlos). Só texto transcrito e mensagens, sem áudio, sem link, sem telefone.
-- Aplicada no banco em 28/12 (Carlos escolheu "Ligar e testar"). As rotinas da limpeza e do aquecer (aquecer-conversas.sql) estão agendadas no banco desde 28/12 (teste real com a chave da OpenAI passou).

create table if not exists public.tarefas_srv_conversas (
  talk_id bigint not null,
  msg_id text not null,
  quem text not null check (quem in ('paciente', 'equipe')),
  texto text not null check (length(texto) <= 4000),  -- igual a LIMITE_CACHE em kf-tarefas (teste em tests/leitura.test.js)
  transcrito boolean not null default false,
  criado_em timestamptz not null default now(),
  primary key (talk_id, msg_id)
);

alter table public.tarefas_srv_conversas enable row level security;
-- sem políticas: a chave pública não lê nem escreve. Só a função (chave de serviço) acessa.
revoke all on public.tarefas_srv_conversas from anon, authenticated;
-- Sem este grant a gravação do cache falha em banco novo (service_role não recebe permissão automática em tabela nova).
grant select, insert, update on public.tarefas_srv_conversas to service_role;

create index if not exists tarefas_srv_conversas_criado_idx on public.tarefas_srv_conversas (criado_em);

-- apagar em 7 dias (prazo proposto, a confirmar com o Carlos)
create or replace function public.tarefas_srv_conversas_limpar()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from public.tarefas_srv_conversas where criado_em < now() - interval '7 days';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.tarefas_srv_conversas_limpar() from public, anon, authenticated;

-- Limpeza diária (28/12, correção): o texto do cache sai depois de 7 dias. Horário: 3h15 de Brasília (6h15 UTC).
select cron.schedule('conversas-limpar-diario', '15 6 * * *', $c$select public.tarefas_srv_conversas_limpar()$c$);
