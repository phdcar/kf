-- Responsável nos dois sentidos (Carlos, 23/12): "é bilateral essa mudança"; "a última atualização é realmente a que vale".
-- A equipe troca a responsável no aplicativo ou no Kommo. tarefas.donos guarda sempre a troca mais recente, com a hora real
-- dela: a do toque no aplicativo ou a do evento no Kommo (não a hora em que o aplicativo leu o Kommo).
-- Rodar ANTES de publicar a kf-tarefas deste PR. Pode rodar de novo sem erro. Nada é apagado das tarefas.

-- 1) quem aparece como autor quando a troca veio do Kommo. Inativa e sem chave: não entra em lista nem recebe paciente
insert into tarefas.pessoas (id, nome, papel, ordem, chave_hash, ativo) values ('kommo', 'Kommo', 'equipe', 99, null, false)
on conflict (id) do nothing;

-- 2) passa para outra colega as tarefas abertas de hoje de um lead (mesma regra do tarefas_mandar).
--    p_antes: só mexe no que é anterior a essa hora (o plano gravado ou uma troca feita depois dela prevalece)
create or replace function tarefas.mover_do_lead(p_lead text, p_para text, p_quem text, p_porque text, p_regra text, p_antes timestamptz)
returns int language plpgsql set search_path to '' as $$
declare
  t tarefas.tarefas;
  g jsonb;
  nk text;
  n int := 0;
begin
  for t in
    select x.* from tarefas.tarefas x join tarefas.pessoas p on p.id = x.pessoa
    where x.data >= tarefas.hoje() and x.estado = 'aberta' and x.pessoa <> p_para and p.papel = 'equipe'
      and regexp_replace(coalesce(x.dados->>'lead', ''), '\D', '', 'g') = p_lead
      and not exists (select 1 from tarefas.ajustes a where a.tarefa = x.id and a.campo = 'pessoa' and a.em >= p_antes)
      and not exists (select 1 from tarefas.planos pl where pl.data = x.data and pl.pessoa = x.pessoa and pl.gravado_em >= p_antes)
    for update of x
  loop
    g := null;
    select x into g from tarefas.planos pl, jsonb_array_elements(pl.grupos) x
     where pl.data = t.data and pl.pessoa = t.pessoa and x->>'id' = t.grupo limit 1;
    nk := t.k;
    if exists (select 1 from tarefas.tarefas o where o.data = t.data and o.pessoa = p_para and o.k = nk) then nk := t.k || '-m' || t.id; end if;
    update tarefas.tarefas x set
      pessoa = p_para,
      k = nk,
      grupo = case when x.grupo = 'atrasadas' then x.grupo else 'recebidas' end,
      dados = x.dados || jsonb_strip_nulls(jsonb_build_object(
        'nivel', coalesce(x.dados->>'nivel', case g->>'c' when 'red' then 'agora' when 'grn' then 'semana' when 'brn' then 'semana' else 'hoje' end),
        'tema', coalesce(x.dados->>'tema', g->>'l')))
    where x.id = t.id;
    insert into tarefas.ajustes (tarefa, quem, campo, de, para, porque, pendencia, regra)
    values (t.id, p_quem, 'pessoa', t.pessoa, p_para, p_porque, false, p_regra);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function tarefas.mover_do_lead(text, text, text, text, text, timestamptz) from public, anon, authenticated;

-- 3) transferir pela ficha: leva junto a tarefa de hoje e aceita devolver a quem já teve a paciente
create or replace function public.transferir_paciente(p_chave text, p_lead text, p_chave_nome text, p_para text, p_de text, p_porque text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  eu tarefas.pessoas;
  para tarefas.pessoas;
  k text;
  l text := nullif(regexp_replace(coalesce(p_lead, ''), '\D', '', 'g'), '');
  q text := btrim(coalesce(p_porque, ''));
  antes text;
  de text;
  movidas int := 0;
begin
  eu := tarefas.quem(p_chave);
  if eu.id is null then raise exception 'acesso negado' using errcode = '28000'; end if;
  if length(q) < 5 then raise exception 'diga o porquê'; end if;
  select * into para from tarefas.pessoas p where p.id = p_para and p.ativo and p.papel = 'equipe';
  if para.id is null then raise exception 'destino inválido'; end if;
  if l is not null then k := 'L' || l;
  elsif length(btrim(coalesce(p_chave_nome, ''))) >= 3 then k := 'N' || btrim(p_chave_nome);
  else raise exception 'paciente sem identificação'; end if;
  if nullif(p_de, '') = para.id then raise exception 'já está com ela'; end if;
  select d.para into antes from tarefas.donos d where d.chave = k;
  -- vale quem a tela mostrava; a troca guardada pode ser mais velha que uma mudança no Kommo
  de := nullif(coalesce(nullif(p_de, ''), antes), para.id);
  insert into tarefas.donos (chave, para, de, quem, porque, em)
  values (k, para.id, de, eu.id, left(q, 500), clock_timestamp())
  on conflict (chave) do update set para = excluded.para, de = excluded.de, quem = excluded.quem,
    porque = excluded.porque, em = excluded.em;
  if l is not null then movidas := tarefas.mover_do_lead(l, para.id, eu.id, left(q, 500), 'mandou', 'infinity'); end if;
  return jsonb_build_object('chave', k, 'para', para.id, 'de', de, 'quem', eu.nome, 'porque', left(q, 500), 'tarefas', movidas);
end $$;
revoke all on function public.transferir_paciente(text, text, text, text, text, text) from public;
grant execute on function public.transferir_paciente(text, text, text, text, text, text) to anon, authenticated;

-- 4) transferir pelo cartão (tarefas_mandar): igual ao que está no ar, mais o registro da troca em tarefas.donos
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
  l text;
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
  l := nullif(regexp_replace(coalesce(t.dados->>'lead', ''), '\D', '', 'g'), '');
  if l is not null then
    insert into tarefas.donos (chave, para, de, quem, porque, em)
    values ('L' || l, para.id, de, eu.id, left(q, 500), clock_timestamp())
    on conflict (chave) do update set para = excluded.para, de = excluded.de, quem = excluded.quem,
      porque = excluded.porque, em = excluded.em;
  end if;
  return tarefas.json_tarefa(t);
end $$;
revoke all on function public.tarefas_mandar(text, bigint, text, text) from public;
grant execute on function public.tarefas_mandar(text, bigint, text, text) to anon, authenticated;

-- 5) mudanças lidas do Kommo: [{lead, de, para, em (segundos)}], uma por lead (a mais recente). para nulo = campo esvaziado.
--    Só vale o que é mais novo que a troca guardada, então um valor antigo do Kommo nunca desfaz a troca do aplicativo.
create or replace function public.tarefas_srv_responsavel_kommo(p jsonb)
returns int language plpgsql security definer set search_path to '' as $$
declare
  r record;
  d tarefas.donos;
  k text;
  ok_para boolean;
  n int := 0;
begin
  for r in select x.lead, x.de, x.para, to_timestamp(x.em) as em
           from jsonb_to_recordset(coalesce(p, '[]'::jsonb)) as x(lead text, de text, para text, em double precision)
           where x.lead ~ '^\d+$' and x.em is not null order by x.em
  loop
    k := 'L' || r.lead;
    d := null;
    select * into d from tarefas.donos o where o.chave = k for update;
    if d.chave is not null and d.em >= r.em then continue; end if;
    ok_para := exists (select 1 from tarefas.pessoas p where p.id = r.para and p.ativo and p.papel = 'equipe');
    -- o próprio aplicativo gravou no Kommo: a troca já está guardada, com quem fez e o porquê
    if ok_para and d.para = r.para then continue; end if;
    if ok_para and r.de is distinct from r.para and exists (select 1 from tarefas.pessoas p where p.id = r.de and p.papel = 'equipe') then
      insert into tarefas.donos (chave, para, de, quem, porque, em) values (k, r.para, r.de, 'kommo', 'Trocada no Kommo', r.em)
      on conflict (chave) do update set para = excluded.para, de = excluded.de, quem = excluded.quem,
        porque = excluded.porque, em = excluded.em;
    else
      -- campo esvaziado ou preenchido pela primeira vez: volta a valer o que está no Kommo
      delete from tarefas.donos o where o.chave = k;
    end if;
    if ok_para then perform tarefas.mover_do_lead(r.lead, r.para, 'kommo', 'Trocada no Kommo', 'kommo', r.em); end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.tarefas_srv_responsavel_kommo(jsonb) from public, anon, authenticated;
grant execute on function public.tarefas_srv_responsavel_kommo(jsonb) to service_role;
