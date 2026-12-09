-- Plano do dia KF (tarefas da Renata, da Deise e do Carlos)
-- Tudo fica no schema "tarefas", que NÃO é exposto pela API. A página só chama duas funções
-- públicas (tarefas_abrir e tarefas_marcar), e cada uma exige a chave pessoal de quem abre.
-- Só o hash (sha256) da chave fica gravado.

create schema if not exists tarefas;
revoke all on schema tarefas from public, anon, authenticated;

create table if not exists tarefas.pessoas (
  id text primary key,
  nome text not null,
  papel text not null check (papel in ('equipe','dono')),
  ordem int not null default 0,
  chave_hash text unique,
  ativo boolean not null default true
);

-- Cabeçalho do dia de cada pessoa: título, frase, dica, grupos (id, rótulo, cor, descrição) e alertas.
create table if not exists tarefas.planos (
  data date not null,
  pessoa text not null references tarefas.pessoas(id),
  titulo text,
  sub text,
  dica jsonb,
  grupos jsonb not null default '[]',
  alertas jsonb not null default '[]',
  gravado_em timestamptz not null default now(),
  primary key (data, pessoa)
);

create table if not exists tarefas.tarefas (
  id bigint generated always as identity primary key,
  data date not null,
  pessoa text not null references tarefas.pessoas(id),
  k text not null,
  grupo text not null,
  ordem int not null default 0,
  obrigatoria boolean not null default false,
  dados jsonb not null default '{}',
  estado text not null default 'aberta' check (estado in ('aberta','feita','adiada')),
  marcado_em timestamptz,
  marcado_por text,
  motivo text,
  veio_de bigint references tarefas.tarefas(id) on delete set null,
  unique (data, pessoa, k)
);
create index if not exists tarefas_data_pessoa on tarefas.tarefas (data, pessoa);

-- Histórico de cada toque (quem, quando, o quê)
create table if not exists tarefas.eventos (
  id bigint generated always as identity primary key,
  tarefa bigint not null references tarefas.tarefas(id) on delete cascade,
  quando timestamptz not null default now(),
  quem text not null,
  estado text not null,
  motivo text
);

alter table tarefas.pessoas enable row level security;
alter table tarefas.planos enable row level security;
alter table tarefas.tarefas enable row level security;
alter table tarefas.eventos enable row level security;
revoke all on all tables in schema tarefas from public, anon, authenticated;

-- dia de hoje no horário da clínica (Salvador)
create or replace function tarefas.hoje() returns date language sql stable set search_path = '' as
$$ select (now() at time zone 'America/Bahia')::date $$;

create or replace function tarefas.quem(p_chave text) returns tarefas.pessoas
language sql stable security definer set search_path = '' as $$
  select p.* from tarefas.pessoas p
  where p.ativo and p.chave_hash is not null and length(coalesce(p_chave,'')) >= 20
    and p.chave_hash = encode(extensions.digest(p_chave, 'sha256'), 'hex')
$$;

create or replace function tarefas.json_tarefa(t tarefas.tarefas) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'k', t.k, 'grupo', t.grupo, 'ordem', t.ordem,
    'obrigatoria', t.obrigatoria, 'dados', t.dados, 'estado', t.estado,
    'marcado_em', t.marcado_em, 'marcado_por', t.marcado_por, 'motivo', t.motivo,
    'atrasada_de', (select o.data from tarefas.tarefas o where o.id = t.veio_de))
$$;

-- Abre o dia. Equipe recebe só o próprio plano; o dono recebe todos.
create or replace function public.tarefas_abrir(p_chave text, p_data date default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  eu tarefas.pessoas;
  d date;
  hoje date := tarefas.hoje();
begin
  eu := tarefas.quem(p_chave);
  if eu.id is null then
    raise exception 'acesso negado' using errcode = '28000';
  end if;
  d := coalesce(p_data,
    (select max(data) from tarefas.planos where data <= hoje),
    (select min(data) from tarefas.planos where data > hoje),
    hoje);
  return jsonb_build_object(
    'eu', jsonb_build_object('id', eu.id, 'nome', eu.nome, 'papel', eu.papel),
    'data', d,
    'hoje', hoje,
    'agora', now(),
    'pessoas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'nome', p.nome, 'papel', p.papel,
        'plano', (select to_jsonb(pl) - 'pessoa' - 'data' from tarefas.planos pl where pl.data = d and pl.pessoa = p.id),
        'tarefas', coalesce((select jsonb_agg(tarefas.json_tarefa(t) order by t.ordem, t.id)
                             from tarefas.tarefas t where t.data = d and t.pessoa = p.id), '[]'::jsonb)
      ) order by p.ordem)
      from tarefas.pessoas p
      where p.ativo and (p.id = eu.id or eu.papel = 'dono')
    ), '[]'::jsonb)
  );
end $$;

-- Marca, desmarca ou deixa para amanhã. Cada pessoa só mexe nas próprias tarefas.
create or replace function public.tarefas_marcar(p_chave text, p_id bigint, p_estado text, p_motivo text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  eu tarefas.pessoas;
  t tarefas.tarefas;
  m text := nullif(btrim(coalesce(p_motivo, '')), '');
begin
  eu := tarefas.quem(p_chave);
  if eu.id is null then
    raise exception 'acesso negado' using errcode = '28000';
  end if;
  if p_estado not in ('aberta','feita','adiada') then
    raise exception 'estado inválido';
  end if;
  if p_estado = 'adiada' and (m is null or length(m) < 3) then
    raise exception 'diga o motivo';
  end if;
  update tarefas.tarefas x set
    estado = p_estado,
    marcado_em = case when p_estado = 'aberta' then null else now() end,
    marcado_por = case when p_estado = 'aberta' then null else eu.nome end,
    motivo = case when p_estado = 'adiada' then left(m, 200) else null end
  where x.id = p_id and x.pessoa = eu.id
  returning * into t;
  if t.id is null then
    raise exception 'tarefa não encontrada';
  end if;
  insert into tarefas.eventos (tarefa, quem, estado, motivo) values (t.id, eu.id, p_estado, t.motivo);
  return tarefas.json_tarefa(t);
end $$;

-- Usado pelo Claude (não pela página): grava ou atualiza o plano de um dia sem apagar o que já foi marcado.
-- p = {"data":"2026-12-10","pessoas":{"renata":{"titulo":..,"sub":..,"dica":..,"alertas":[..],
--       "grupos":[{"id":..,"l":..,"c":..,"d":..,"obrigatoria":bool,"it":[{"k":..,"n":..,...}]}]}}}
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
      and t.veio_de is null and not (t.k = any(ks));
  end loop;
  return n;
end $$;

-- Usado pelo Claude de manhã: o que ficou aberto ou foi deixado para amanhã entra no dia seguinte
-- como "atrasada de ontem" (grupo "atrasadas"). Só da equipe. Não duplica se rodar duas vezes.
create or replace function tarefas.levar_pendentes(de date, para date) returns int
language plpgsql volatile set search_path = '' as $$
declare n int;
begin
  insert into tarefas.tarefas (data, pessoa, k, grupo, ordem, obrigatoria, dados, veio_de)
  select para, t.pessoa, 'atr-' || t.id, 'atrasadas', -1000 + t.ordem, t.obrigatoria,
         t.dados || jsonb_build_object('motivo_ontem', t.motivo, 'estado_ontem', t.estado), t.id
  from tarefas.tarefas t
  join tarefas.pessoas p on p.id = t.pessoa and p.papel = 'equipe'
  where t.data = de and t.estado in ('aberta','adiada')
  on conflict (data, pessoa, k) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Usado pelo Claude: troca a chave de uma pessoa (o link antigo para de funcionar). Devolve a chave nova.
create or replace function tarefas.nova_chave(p_pessoa text) returns text
language plpgsql volatile set search_path = '' as $$
declare c text := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_');
begin
  update tarefas.pessoas set chave_hash = encode(extensions.digest(c, 'sha256'), 'hex') where id = p_pessoa;
  if not found then raise exception 'pessoa não encontrada'; end if;
  return c;
end $$;

revoke all on all functions in schema tarefas from public, anon, authenticated;
revoke all on function public.tarefas_abrir(text, date) from public;
revoke all on function public.tarefas_marcar(text, bigint, text, text) from public;
grant execute on function public.tarefas_abrir(text, date) to anon, authenticated;
grant execute on function public.tarefas_marcar(text, bigint, text, text) to anon, authenticated;

insert into tarefas.pessoas (id, nome, papel, ordem) values
  ('renata', 'Renata', 'equipe', 1), ('deise', 'Deise', 'equipe', 2), ('carlos', 'Carlos', 'dono', 3)
on conflict (id) do nothing;
