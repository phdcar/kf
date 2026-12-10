-- Item 2 (Carlos, 10/12): reagendar com calendário e volta no dia escolhido. Rodar DEPOIS de migracao-fila.sql.
-- 1) levar_pendentes: a reagendada volta no dia escolhido mesmo que seja daqui a 60 dias (antes só olhava 10 dias)
--    e leva junto a nota e o dia em que foi combinado.
-- 2) tarefas.virar_dia(): roda sozinha às 5h05 (Salvador), de segunda a sábado; leva as abertas do último dia com
--    tarefas como atrasadas e traz as combinadas para hoje. Não duplica se o Claude também rodar levar_pendentes.
-- 3) tarefas_abrir: abre no dia de hoje assim que houver tarefa de hoje, e mostra o que ainda vai voltar.
-- Pode rodar de novo sem erro.

create or replace function tarefas.levar_pendentes(de date, para date)
 returns integer language plpgsql set search_path to ''
as $$
declare n int; m int;
begin
  insert into tarefas.tarefas (data, pessoa, k, grupo, ordem, obrigatoria, dados, veio_de)
  select para, t.pessoa, 'atr-' || t.id, 'atrasadas', -1000 + t.ordem, t.obrigatoria,
         t.dados || tarefas.ajustes_vigentes(t.id) || jsonb_build_object('motivo_ontem', t.motivo, 'estado_ontem', t.estado), t.id
  from tarefas.tarefas t
  join tarefas.pessoas p on p.id = t.pessoa and p.papel = 'equipe'
  where t.data = de and t.estado = 'aberta'
    and not exists (select 1 from tarefas.tarefas c where c.veio_de = t.id)
  on conflict (data, pessoa, k) do nothing;
  get diagnostics n = row_count;
  insert into tarefas.tarefas (data, pessoa, k, grupo, ordem, obrigatoria, dados, veio_de)
  select para, t.pessoa, 'atr-' || t.id, t.grupo, -2000 + t.ordem, t.obrigatoria,
         t.dados || tarefas.ajustes_vigentes(t.id) || jsonb_build_object('motivo_ontem', t.motivo, 'estado_ontem', 'adiada',
           'combinado', true, 'nivel', 'agora', 'nota_ontem', t.nota, 'volta_de', t.data), t.id
  from tarefas.tarefas t
  join tarefas.pessoas p on p.id = t.pessoa and p.papel = 'equipe'
  where t.estado = 'adiada' and t.data < para and t.data >= para - 70
    and coalesce(t.volta, t.data + 1) <= para
    and not exists (select 1 from tarefas.tarefas c where c.veio_de = t.id)
  on conflict (data, pessoa, k) do nothing;
  get diagnostics m = row_count;
  return n + m;
end $$;

create or replace function tarefas.virar_dia()
 returns integer language plpgsql set search_path to ''
as $$
declare hoje date := tarefas.hoje(); ontem date;
begin
  ontem := coalesce((select max(data) from tarefas.tarefas where data < hoje), hoje - 1);
  return tarefas.levar_pendentes(ontem, hoje);
end $$;
revoke all on function tarefas.virar_dia() from public, anon, authenticated;

select cron.unschedule('kf-virar-dia') where exists (select 1 from cron.job where jobname = 'kf-virar-dia');
select cron.schedule('kf-virar-dia', '5 8 * * 1-6', $c$ select tarefas.virar_dia() $c$);

-- tarefas_abrir: abre no dia de hoje assim que houver tarefa de hoje (as combinadas que voltaram entram cedo),
-- e devolve 'voltam': o que foi adiado/reagendado e ainda vai voltar (de cada uma; o Carlos vê todas).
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
        and not exists (select 1 from tarefas.tarefas c where c.veio_de = t.id)), '[]'::jsonb)
  );
end $$;

