-- Transferir paciente (Carlos, 23/12): o novo plano do dia não apaga a tarefa que a equipe mandou para esta pessoa.
-- Antes, regravar o plano de quem recebeu apagava a tarefa recebida (está aberta e fora do plano dela).
-- Só troca gravar_plano; o resto segue igual. Pode rodar de novo sem erro. Não mexe em Kommo nem no Faccia.

create or replace function tarefas.gravar_plano(p jsonb) returns int
language plpgsql volatile set search_path = '' as $$
declare
  d date := (p->>'data')::date;
  pid text;
  pp jsonb;
  g jsonb;
  it jsonb;
  n int := 0;
  o int;
  ks text[];
begin
  for pid, pp in select * from jsonb_each(p->'pessoas') loop
    insert into tarefas.planos (data, pessoa, titulo, sub, dica, grupos, alertas, gravado_em)
    values (d, pid, pp->>'titulo', pp->>'sub', pp->'dica',
      coalesce((select jsonb_agg(x - 'it') from jsonb_array_elements(pp->'grupos') x), '[]'),
      coalesce(pp->'alertas', '[]'), now())
    on conflict (data, pessoa) do update set titulo = excluded.titulo, sub = excluded.sub, dica = excluded.dica,
      grupos = excluded.grupos, alertas = excluded.alertas, gravado_em = now();
    ks := '{}';
    o := 0;
    for g in select * from jsonb_array_elements(pp->'grupos') loop
      for it in select * from jsonb_array_elements(coalesce(g->'it', '[]')) loop
        o := o + 1;
        ks := ks || (it->>'k');
        insert into tarefas.tarefas (data, pessoa, k, grupo, ordem, obrigatoria, dados)
        values (d, pid, it->>'k', g->>'id', o, coalesce((g->>'obrigatoria')::boolean, false), it - 'k')
        on conflict (data, pessoa, k) do update set grupo = excluded.grupo, ordem = excluded.ordem,
          obrigatoria = excluded.obrigatoria, dados = excluded.dados;
        n := n + 1;
      end loop;
    end loop;
    delete from tarefas.tarefas t where t.data = d and t.pessoa = pid and t.estado = 'aberta'
      and t.veio_de is null and not (t.k = any(ks))
      -- tarefa mandada para esta pessoa por outra colega (tarefas_mandar) fica, mesmo fora do plano dela
      and not exists (select 1 from tarefas.ajustes a where a.tarefa = t.id and a.campo = 'pessoa');
  end loop;
  return n;
end $$;

