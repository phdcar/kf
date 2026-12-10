-- Nomes sempre no padrão (Carlos, 10/12): "Sempre a primeira letra dos nomes em maiúscula, o resto minúscula,
-- e de minúscula. Deixe como padrão, que não consiga fazer diferente disso em todo o nosso ecossistema."
-- A mesma regra está na página (app.js, nomeBonito) e no servidor (kf-tarefas, nomeBonito).
-- Partículas sempre minúsculas (menos se forem a primeira palavra): de, da, do, das, dos, e.
-- Pode rodar de novo sem erro. Não mexe em Kommo nem no Faccia.

-- 1) a regra
create or replace function tarefas.nome_bonito(p text)
 returns text language sql immutable set search_path to ''
as $$
  select coalesce(string_agg(
           case when x.o > 1 and lower(x.w) in ('de', 'da', 'do', 'das', 'dos', 'e') then lower(x.w)
                else initcap(lower(x.w)) end, ' ' order by x.o), '')
  from regexp_split_to_table(btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')), ' ') with ordinality as x(w, o)
  where x.w <> ''
$$;

-- 2) quando um cartão é de paciente: marcado com "pac": true, ligado a um lead, ou no formato "Nome S."
create or replace function tarefas.eh_nome(d jsonb)
 returns boolean language sql immutable set search_path to ''
as $$
  select coalesce(d->>'n', '') <> '' and (
    coalesce((d->>'pac')::boolean, false)
    or coalesce(d->>'lead', '') <> ''
    or btrim(d->>'n') ~ '^[[:alpha:]''’-]+( [[:alpha:]''’-]+)* [[:alpha:]]\.$')
$$;

-- 3) o banco arruma o nome sozinho a cada gravação: nenhum caminho (plano da manhã, transferência, ajuste) grava diferente
create or replace function tarefas.arrumar_nome()
 returns trigger language plpgsql set search_path to ''
as $$
begin
  if new.dados is not null and tarefas.eh_nome(new.dados) then
    new.dados := jsonb_set(new.dados, '{n}', to_jsonb(tarefas.nome_bonito(new.dados->>'n')));
  end if;
  return new;
end $$;

drop trigger if exists tarefas_arrumar_nome on tarefas.tarefas;
create trigger tarefas_arrumar_nome before insert or update of dados on tarefas.tarefas
  for each row execute function tarefas.arrumar_nome();

-- 4) arruma o que já está gravado (só cartões de paciente; os títulos de tarefa não mudam)
update tarefas.tarefas t set dados = t.dados
 where tarefas.eh_nome(t.dados) and t.dados->>'n' is distinct from tarefas.nome_bonito(t.dados->>'n');
