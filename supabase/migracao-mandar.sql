-- Mandar paciente entre Renata e Deise (Carlos, 10/12): "a Deise pode mandar o paciente para a Renata e vice-versa".
-- Regra da casa: a Renata cuida de leads; a Deise de pacientes da casa (retorno, recorrência, rechamada e resgate).
-- O cartão sai da lista de quem mandou e entra na de quem recebeu (a mesma tarefa, então o histórico vai junto).
-- O registro fica na tabela de mudanças (tarefas.ajustes, campo 'pessoa'): quem mandou, de quem, para quem, quando e por quê.
-- Só muda de lista: nada no Kommo e nada na agenda do Faccia. Pode rodar de novo sem erro.

-- 1) a tabela de mudanças passa a aceitar o campo 'pessoa'
alter table tarefas.ajustes drop constraint if exists ajustes_campo_check;
alter table tarefas.ajustes add constraint ajustes_campo_check check (campo in ('nivel', 'm', 'agenda', 'pessoa'));

-- 2) a troca de lista não entra nos dados que passam para o dia seguinte (a tarefa já está na lista certa)
create or replace function tarefas.ajustes_vigentes(p_tarefa bigint)
 returns jsonb language sql stable set search_path to ''
as $$
  select coalesce(jsonb_object_agg(x.campo, x.para), '{}'::jsonb)
  from (select distinct on (a.campo) a.campo, a.para from tarefas.ajustes a
        where a.tarefa = p_tarefa and a.campo <> 'pessoa' order by a.campo, a.em desc, a.id desc) x
$$;

-- 3) mandar: a dona da tarefa (ou o Carlos) manda uma tarefa aberta da equipe para a outra pessoa da equipe.
--    O porquê é obrigatório. A prioridade e o tema do grupo de origem vão junto no cartão.
create or replace function public.tarefas_mandar(p_chave text, p_id bigint, p_para text, p_porque text)
 returns jsonb language plpgsql security definer set search_path to ''
as $$
declare
  eu tarefas.pessoas;
  t tarefas.tarefas;
  para tarefas.pessoas;
  q text := btrim(coalesce(p_porque, ''));
  g jsonb;
  nk text;
  de text;
begin
  eu := tarefas.quem(p_chave);
  if eu.id is null then raise exception 'acesso negado' using errcode = '28000'; end if;
  if length(q) < 5 then raise exception 'diga o porquê'; end if;
  select * into t from tarefas.tarefas x where x.id = p_id and (x.pessoa = eu.id or eu.papel = 'dono') for update;
  if t.id is null then raise exception 'tarefa não encontrada'; end if;
  if t.estado <> 'aberta' then raise exception 'só dá para mandar tarefa aberta'; end if;
  if not exists (select 1 from tarefas.pessoas p where p.id = t.pessoa and p.papel = 'equipe') then raise exception 'só tarefas da equipe'; end if;
  select * into para from tarefas.pessoas p where p.id = p_para and p.ativo and p.papel = 'equipe';
  if para.id is null then raise exception 'destino inválido'; end if;
  if para.id = t.pessoa then raise exception 'já está na lista dela'; end if;
  de := t.pessoa;
  -- prioridade e tema do grupo de origem (o plano de quem recebe não tem esse grupo)
  select x into g from tarefas.planos pl, jsonb_array_elements(pl.grupos) x
   where pl.data = t.data and pl.pessoa = t.pessoa and x->>'id' = t.grupo limit 1;
  nk := t.k;
  if exists (select 1 from tarefas.tarefas o where o.data = t.data and o.pessoa = para.id and o.k = nk) then nk := t.k || '-m' || t.id; end if;
  update tarefas.tarefas x set
    pessoa = para.id,
    k = nk,
    grupo = case when x.grupo = 'atrasadas' then x.grupo else 'recebidas' end,
    dados = x.dados || jsonb_strip_nulls(jsonb_build_object(
      'nivel', coalesce(x.dados->>'nivel', case g->>'c' when 'red' then 'agora' when 'grn' then 'semana' when 'brn' then 'semana' else 'hoje' end),
      'tema', coalesce(x.dados->>'tema', g->>'l')))
  where x.id = t.id
  returning * into t;
  insert into tarefas.ajustes (tarefa, quem, campo, de, para, porque, pendencia, regra)
  values (t.id, eu.id, 'pessoa', de, para.id, left(q, 500), false, 'mandou');
  return tarefas.json_tarefa(t);
end $$;
revoke all on function public.tarefas_mandar(text, bigint, text, text) from public;
grant execute on function public.tarefas_mandar(text, bigint, text, text) to anon, authenticated;

-- 4) tarefas_abrir devolve também 'mandadas': o que a pessoa mandou neste dia (o Carlos vê todas),
--    para quem mandou ver que saiu da lista dela e para onde foi.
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
    (select max(x.data) from (select data from tarefas.planos union all select data from tarefas.tarefas) x where x.data <= hoje),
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
      where a.pendencia and a.aval is not null and a.aval_em > now() - interval '36 hours'), '[]'::jsonb) end,
    'voltam', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'pessoa', t.pessoa, 'data', t.data, 'volta', t.volta, 'n', t.dados->>'n',
          'lead', t.dados->>'lead', 'motivo', t.motivo, 'nota', t.nota, 'marcado_por', t.marcado_por) order by t.volta, t.id)
      from tarefas.tarefas t
      where t.estado = 'adiada' and t.volta > d and t.data >= d - 70
        and (t.pessoa = eu.id or eu.papel = 'dono')
        and not exists (select 1 from tarefas.tarefas c where c.veio_de = t.id)), '[]'::jsonb),
    'mandadas', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'tarefa', t.id, 'n', t.dados->>'n', 'lead', t.dados->>'lead',
          'de', a.de, 'para', a.para, 'agora_com', t.pessoa, 'estado', t.estado, 'porque', a.porque, 'em', a.em, 'quem', q.nome) order by a.em desc, a.id desc)
      from tarefas.ajustes a join tarefas.tarefas t on t.id = a.tarefa join tarefas.pessoas q on q.id = a.quem
      where a.campo = 'pessoa' and t.data = d and (a.de = eu.id or eu.papel = 'dono')), '[]'::jsonb)
  );
end $$;
