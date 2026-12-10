-- Item 4 (Carlos, 10/12): histórico por paciente. Ao tocar no nome, a página mostra o que foi feito, adiado,
-- reagendado, desfeito e mudado, por quem, quando e com o porquê (últimos 90 dias, todas as listas).
-- Acha a paciente pelo código do lead do Kommo; sem código, pelo nome completo. Só leitura. Pode rodar de novo sem erro.

create index if not exists tarefas_lead on tarefas.tarefas ((dados->>'lead'));

create or replace function public.tarefas_historico(p_chave text, p_lead text default null, p_nome text default null)
 returns jsonb language plpgsql stable security definer set search_path to ''
as $$
declare
  eu tarefas.pessoas;
  l text := nullif(btrim(coalesce(p_lead, '')), '');
  n text := lower(btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g')));
begin
  eu := tarefas.quem(p_chave);
  if eu.id is null then raise exception 'acesso negado' using errcode = '28000'; end if;
  if l is null and length(n) < 5 then raise exception 'paciente não informada'; end if;
  return coalesce((
    select jsonb_agg(x.j order by x.data desc, x.id desc) from (
      select t.id, t.data, jsonb_build_object(
        'id', t.id, 'data', t.data, 'pessoa', p.nome, 'n', t.dados->>'n', 'x', t.dados->>'x', 'lead', t.dados->>'lead',
        'estado', t.estado, 'volta', t.volta, 'nota', t.nota, 'combinado', (t.dados->>'combinado')::boolean,
        'atrasada', t.veio_de is not null and t.dados->>'combinado' is null,
        'eventos', coalesce((select jsonb_agg(jsonb_build_object('em', e.quando, 'quem', q.nome, 'estado', e.estado, 'motivo', e.motivo) order by e.quando, e.id)
            from tarefas.eventos e join tarefas.pessoas q on q.id = e.quem where e.tarefa = t.id), '[]'::jsonb),
        'ajustes', coalesce((select jsonb_agg(jsonb_build_object('em', a.em, 'quem', q.nome, 'campo', a.campo, 'de', a.de, 'para', a.para,
            'porque', a.porque, 'pendencia', a.pendencia, 'aval', a.aval, 'aval_em', a.aval_em, 'aval_porque', a.aval_porque) order by a.em, a.id)
            from tarefas.ajustes a join tarefas.pessoas q on q.id = a.quem where a.tarefa = t.id), '[]'::jsonb)) j
      from tarefas.tarefas t join tarefas.pessoas p on p.id = t.pessoa
      where t.data > tarefas.hoje() - 90
        and (case when l is not null then t.dados->>'lead' = l or (t.dados->>'lead' is null and length(n) >= 5 and lower(btrim(regexp_replace(coalesce(t.dados->>'n', ''), '\s+', ' ', 'g'))) = n)
                  else lower(btrim(regexp_replace(coalesce(t.dados->>'n', ''), '\s+', ' ', 'g'))) = n end)
      order by t.data desc, t.id desc limit 80) x), '[]'::jsonb);
end $$;
revoke all on function public.tarefas_historico(text, text, text) from public;
grant execute on function public.tarefas_historico(text, text, text) to anon, authenticated;
