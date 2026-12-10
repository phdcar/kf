-- Item 3 (Carlos, 10/12): fila única do que pede a avaliação do Carlos.
-- Entra na fila toda mudança da equipe marcada como pendência (prioridade que baixou, mensagem com valor ou promessa,
-- pedido de avaliação, reagendamento e nota com pendência). Concordo / Não concordo; o "não concordo" pede o porquê,
-- que a equipe vê no cartão. O resumo das 9h e das 15h do Carlos lista essa fila. Pode rodar de novo sem erro.

alter table tarefas.ajustes add column if not exists aval_porque text;

drop function if exists public.tarefas_avaliar(text, bigint, text);
create or replace function public.tarefas_avaliar(p_chave text, p_ajuste bigint, p_aval text, p_porque text default null)
 returns jsonb language plpgsql security definer set search_path to ''
as $$
declare eu tarefas.pessoas; a tarefas.ajustes; q text := nullif(btrim(coalesce(p_porque, '')), '');
begin
  eu := tarefas.quem(p_chave);
  if eu.id is null or eu.papel <> 'dono' then raise exception 'acesso negado' using errcode = '28000'; end if;
  if p_aval not in ('ok','nao') then raise exception 'avaliação inválida'; end if;
  if p_aval = 'nao' and length(coalesce(q, '')) < 5 then raise exception 'diga o porquê'; end if;
  update tarefas.ajustes x set aval = p_aval, aval_em = now(), aval_porque = left(q, 500) where x.id = p_ajuste returning * into a;
  if a.id is null then raise exception 'mudança não encontrada'; end if;
  return jsonb_build_object('id', a.id, 'aval', a.aval, 'aval_porque', a.aval_porque, 'aval_em', a.aval_em);
end $$;
revoke all on function public.tarefas_avaliar(text, bigint, text, text) from public;
grant execute on function public.tarefas_avaliar(text, bigint, text, text) to anon, authenticated;

-- o cartão mostra a avaliação do Carlos (e o porquê do "não concordo")
create or replace function tarefas.json_tarefa(t tarefas.tarefas)
 returns jsonb language sql stable set search_path to ''
as $$
  select jsonb_build_object('id', t.id, 'k', t.k, 'grupo', t.grupo, 'ordem', t.ordem,
    'obrigatoria', t.obrigatoria, 'dados', t.dados, 'estado', t.estado,
    'marcado_em', t.marcado_em, 'marcado_por', t.marcado_por, 'motivo', t.motivo,
    'volta', t.volta, 'nota', t.nota,
    'atrasada_de', (select o.data from tarefas.tarefas o where o.id = t.veio_de),
    'ajustes', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'campo', a.campo, 'de', a.de, 'para', a.para,
        'porque', a.porque, 'quem', p.nome, 'em', a.em, 'pendencia', a.pendencia, 'regra', a.regra, 'aval', a.aval,
        'aval_em', a.aval_em, 'aval_porque', a.aval_porque) order by a.em, a.id)
      from tarefas.ajustes a join tarefas.pessoas p on p.id = a.quem where a.tarefa = t.id), '[]'::jsonb),
    'desfeito', case when t.estado = 'aberta' then (
      select jsonb_build_object('quem', p.nome, 'em', e.quando, 'porque', substr(e.motivo, 11))
      from (select * from tarefas.eventos e0 where e0.tarefa = t.id order by e0.quando desc, e0.id desc limit 1) e
      join tarefas.pessoas p on p.id = e.quem
      where e.motivo like 'desfeito: %') end)
$$;

-- um item da fila (usado no tarefas_abrir e no resumo das 9h/15h)
create or replace function tarefas.json_fila(a tarefas.ajustes)
 returns jsonb language sql stable set search_path to ''
as $$
  select jsonb_build_object('id', a.id, 'campo', a.campo, 'de', a.de, 'para', a.para, 'porque', a.porque,
    'quem', p.nome, 'pessoa', p.id, 'em', a.em, 'regra', a.regra, 'aval', a.aval, 'aval_em', a.aval_em, 'aval_porque', a.aval_porque,
    'tarefa', t.id, 'data', t.data, 'n', t.dados->>'n', 'x', t.dados->>'x', 'lead', t.dados->>'lead',
    'estado', t.estado, 'volta', t.volta, 'nota', t.nota, 'motivo', t.motivo)
  from tarefas.tarefas t, tarefas.pessoas p where t.id = a.tarefa and p.id = a.quem
$$;

-- tarefas_abrir: o Carlos recebe a fila (até 14 dias) e o que ele avaliou nas últimas 36 horas
create or replace function public.tarefas_abrir(p_chave text, p_data date default null)
 returns jsonb language plpgsql stable security definer set search_path to ''
as $$
declare
  eu tarefas.pessoas;
  d date;
  hoje date := tarefas.hoje();
begin
  eu := tarefas.quem(p_chave);
  if eu.id is null then raise exception 'acesso negado' using errcode = '28000'; end if;
  d := coalesce(p_data,
    (select max(data) from tarefas.planos where data <= hoje),
    (select min(data) from tarefas.planos where data > hoje),
    hoje);
  return jsonb_build_object(
    'eu', jsonb_build_object('id', eu.id, 'nome', eu.nome, 'papel', eu.papel),
    'data', d, 'hoje', hoje, 'agora', now(),
    'pessoas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'nome', p.nome, 'papel', p.papel,
        'plano', (select to_jsonb(pl) - 'pessoa' - 'data' from tarefas.planos pl where pl.data = d and pl.pessoa = p.id),
        'tarefas', coalesce((select jsonb_agg(tarefas.json_tarefa(t) order by t.ordem, t.id)
                             from tarefas.tarefas t where t.data = d and t.pessoa = p.id), '[]'::jsonb)
      ) order by p.ordem)
      from tarefas.pessoas p
      where p.ativo and (p.id = eu.id or eu.papel = 'dono')
    ), '[]'::jsonb),
    'avaliar', case when eu.papel = 'dono' then coalesce((
      select jsonb_agg(tarefas.json_fila(a) order by a.em, a.id) from tarefas.ajustes a
      where a.pendencia and a.aval is null and a.em > now() - interval '14 days'), '[]'::jsonb) end,
    'avaliadas', case when eu.papel = 'dono' then coalesce((
      select jsonb_agg(tarefas.json_fila(a) order by a.aval_em desc, a.id) from tarefas.ajustes a
      where a.pendencia and a.aval is not null and a.aval_em > now() - interval '36 hours'), '[]'::jsonb) end
  );
end $$;

-- resumo das 9h e das 15h: a fila do Carlos vai junto (quem, paciente, o quê)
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
        'equipe', case when p.papel = 'dono' then (select jsonb_agg(jsonb_build_object('nome', e.nome,
            'abertas', (select count(*) from tarefas.tarefas t where t.pessoa = e.id and t.data = hoje and t.estado = 'aberta'),
            'atrasadas', (select count(*) from tarefas.tarefas t where t.pessoa = e.id and t.data = hoje and t.estado = 'aberta' and t.veio_de is not null)) order by e.ordem)
          from tarefas.pessoas e where e.ativo and e.papel = 'equipe') end))
      from tarefas.push s join tarefas.pessoas p on p.id = s.pessoa where p.ativo), '[]'::jsonb),
    'esperando', (select c.dados->'semRetorno' from tarefas.cache c where c.k = 'kommo-sinais-v1'));
end $$;
revoke all on function tarefas.json_fila(tarefas.ajustes) from public, anon, authenticated;
