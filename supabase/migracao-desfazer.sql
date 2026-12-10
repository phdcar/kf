-- Desfazer um item marcado como feito (pedido do Carlos, 10/12).
-- Quem pode: a dona da tarefa (Renata ou Deise na lista delas, Carlos na dele) e o Carlos (papel 'dono') em qualquer lista.
-- O porquê é obrigatório. Nada é apagado: a marcação anterior continua em tarefas.eventos, e o desfazer
-- entra lá também (estado 'aberta', motivo 'desfeito: <porquê>', quem e quando).
create or replace function public.tarefas_desfazer(p_chave text, p_id bigint, p_porque text)
 returns jsonb language plpgsql security definer set search_path to ''
as $$
declare
  eu tarefas.pessoas;
  t tarefas.tarefas;
  q text := btrim(coalesce(p_porque, ''));
begin
  eu := tarefas.quem(p_chave);
  if eu.id is null then raise exception 'acesso negado' using errcode = '28000'; end if;
  if length(q) < 5 then raise exception 'diga o porquê'; end if;
  update tarefas.tarefas x set estado = 'aberta', marcado_em = null, marcado_por = null, motivo = null, volta = null
  where x.id = p_id and x.estado = 'feita' and (x.pessoa = eu.id or eu.papel = 'dono')
  returning * into t;
  if t.id is null then raise exception 'tarefa não encontrada ou não está feita'; end if;
  insert into tarefas.eventos (tarefa, quem, estado, motivo) values (t.id, eu.id, 'aberta', 'desfeito: ' || left(q, 300));
  return tarefas.json_tarefa(t);
end $$;
revoke all on function public.tarefas_desfazer(text, bigint, text) from public;
grant execute on function public.tarefas_desfazer(text, bigint, text) to anon, authenticated;

-- O cartão mostra o último desfazer (quem, quando, porquê) enquanto a tarefa estiver aberta.
create or replace function tarefas.json_tarefa(t tarefas.tarefas)
 returns jsonb language sql stable set search_path to ''
as $$
  select jsonb_build_object('id', t.id, 'k', t.k, 'grupo', t.grupo, 'ordem', t.ordem,
    'obrigatoria', t.obrigatoria, 'dados', t.dados, 'estado', t.estado,
    'marcado_em', t.marcado_em, 'marcado_por', t.marcado_por, 'motivo', t.motivo,
    'volta', t.volta, 'nota', t.nota,
    'atrasada_de', (select o.data from tarefas.tarefas o where o.id = t.veio_de),
    'ajustes', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'campo', a.campo, 'de', a.de, 'para', a.para,
        'porque', a.porque, 'quem', p.nome, 'em', a.em, 'pendencia', a.pendencia, 'regra', a.regra, 'aval', a.aval) order by a.em, a.id)
      from tarefas.ajustes a join tarefas.pessoas p on p.id = a.quem where a.tarefa = t.id), '[]'::jsonb),
    'desfeito', case when t.estado = 'aberta' then (
      select jsonb_build_object('quem', p.nome, 'em', e.quando, 'porque', substr(e.motivo, 11))
      from (select * from tarefas.eventos e0 where e0.tarefa = t.id order by e0.quando desc, e0.id desc limit 1) e
      join tarefas.pessoas p on p.id = e.quem
      where e.motivo like 'desfeito: %') end)
$$;
