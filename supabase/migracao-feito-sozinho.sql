-- Feito sozinho (Carlos, 11/12): o cartão fica feito quando o Kommo mostra que a mensagem saiu, sem ninguém marcar.
-- A função kf-tarefas lê o Kommo (só leitura: hora das mensagens enviadas e quem enviou, nunca o texto) e chama
-- estas duas funções. Só a função do servidor (service_role) pode chamá-las; a página não chama.
-- O que muda: a tarefa de hoje passa de aberta para feita, com marcado_por = 'Kommo' e a hora em que a mensagem saiu.
-- Nada muda no Kommo. Quem desfez um feito não vê o Kommo marcar de novo a mesma tarefa.

-- Tarefas de hoje ainda abertas, com nome de paciente, que o Kommo pode marcar.
create or replace function public.tarefas_srv_kommo_candidatas()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'pessoa', t.pessoa, 'grupo', t.grupo,
      'n', t.dados->>'n', 'lead', t.dados->>'lead', 'm', t.dados ? 'm') order by t.id), '[]'::jsonb)
  from tarefas.tarefas t
  where t.data = tarefas.hoje() and t.estado = 'aberta' and coalesce(btrim(t.dados->>'n'), '') <> ''
    and not exists (select 1 from tarefas.eventos e where e.tarefa = t.id and e.motivo like 'desfeito:%');
$$;

-- p_itens: [{ "id": <tarefa>, "em": "<hora ISO em que a mensagem saiu>" }]. Devolve quantas foram marcadas.
create or replace function public.tarefas_srv_kommo_feito(p_itens jsonb)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  r jsonb;
  t tarefas.tarefas;
  em timestamptz;
  n integer := 0;
begin
  for r in select * from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) loop
    em := least(coalesce((r->>'em')::timestamptz, now()), now());
    t := null;
    update tarefas.tarefas x set estado = 'feita', marcado_em = em, marcado_por = 'Kommo', motivo = null, volta = null
    where x.id = (r->>'id')::bigint and x.estado = 'aberta' and x.data = tarefas.hoje()
      and not exists (select 1 from tarefas.eventos e where e.tarefa = x.id and e.motivo like 'desfeito:%')
    returning * into t;
    if t.id is not null then
      -- no histórico entra no nome da dona da tarefa, com o porquê
      insert into tarefas.eventos (tarefa, quem, estado, motivo, quando)
      values (t.id, t.pessoa, 'feita', 'Feito sozinho: a mensagem saiu no Kommo às ' || to_char(em at time zone 'America/Bahia', 'HH24:MI'), em);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

revoke all on function public.tarefas_srv_kommo_candidatas() from public, anon, authenticated;
revoke all on function public.tarefas_srv_kommo_feito(jsonb) from public, anon, authenticated;
grant execute on function public.tarefas_srv_kommo_candidatas() to service_role;
grant execute on function public.tarefas_srv_kommo_feito(jsonb) to service_role;
