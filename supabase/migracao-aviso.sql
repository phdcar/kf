-- Item 5 (Carlos, 10/12): aviso no celular quando uma tarefa adiada ou reagendada volta no dia combinado.
-- Rodar DEPOIS de migracao-fila.sql e migracao-reagendar.sql (é o virar_dia das 5h05 que traz a tarefa de volta).
-- No lembrete das 9h, quem tem combinada voltando hoje recebe um aviso à parte: "Voltam hoje · 2".
-- Só muda o que a função do lembrete recebe. Pode rodar de novo sem erro.

-- resumo das 9h e das 15h: a fila do Carlos e, para cada uma, as combinadas que voltaram hoje
create or replace function public.tarefas_srv_push(p_segredo text)
 returns jsonb language plpgsql stable security definer set search_path to ''
as $$
declare hoje date := tarefas.hoje();
begin
  if p_segredo is distinct from (select v from tarefas.config where k = 'cron') then raise exception 'negado'; end if;
  return jsonb_build_object(
    'vapid_pub', (select v from tarefas.config where k = 'vapid_pub'),
    'vapid_priv', (select v from tarefas.config where k = 'vapid_priv'),
    'subs', coalesce((select jsonb_agg(jsonb_build_object('pessoa', s.pessoa, 'nome', p.nome, 'papel', p.papel, 'sub', s.sub,
        'abertas', (select count(*) from tarefas.tarefas t where t.pessoa = s.pessoa and t.data = hoje and t.estado = 'aberta'),
        'atrasadas', (select count(*) from tarefas.tarefas t where t.pessoa = s.pessoa and t.data = hoje and t.estado = 'aberta' and t.veio_de is not null),
        'avaliar', case when p.papel = 'dono' then (select count(*) from tarefas.ajustes a where a.pendencia and a.aval is null and a.em > now() - interval '14 days') end,
        'fila', case when p.papel = 'dono' then (select jsonb_agg(tarefas.json_fila(a) order by a.em, a.id) from tarefas.ajustes a
            where a.pendencia and a.aval is null and a.em > now() - interval '14 days') end,
        'voltaram', case when p.papel = 'equipe' then (select jsonb_agg(jsonb_build_object('n', t.dados->>'n', 'motivo', t.dados->>'motivo_ontem',
            'nota', t.dados->>'nota_ontem', 'volta_de', t.dados->>'volta_de') order by t.ordem, t.id)
          from tarefas.tarefas t where t.pessoa = s.pessoa and t.data = hoje and t.estado = 'aberta' and (t.dados->>'combinado')::boolean) end,
        'equipe', case when p.papel = 'dono' then (select jsonb_agg(jsonb_build_object('nome', e.nome,
            'abertas', (select count(*) from tarefas.tarefas t where t.pessoa = e.id and t.data = hoje and t.estado = 'aberta'),
            'atrasadas', (select count(*) from tarefas.tarefas t where t.pessoa = e.id and t.data = hoje and t.estado = 'aberta' and t.veio_de is not null)) order by e.ordem)
          from tarefas.pessoas e where e.ativo and e.papel = 'equipe') end))
      from tarefas.push s join tarefas.pessoas p on p.id = s.pessoa where p.ativo), '[]'::jsonb),
    'esperando', (select c.dados->'semRetorno' from tarefas.cache c where c.k = 'kommo-sinais-v1'));
end $$;
