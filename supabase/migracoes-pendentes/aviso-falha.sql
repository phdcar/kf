-- Aviso automático de falha (29/12, pedido do Carlos): quando o Kommo, o Faccia, a IA ou a transcrição param
-- de responder por 3 pedidos seguidos, ou quando uma rotina agendada deixa de rodar, o Carlos recebe um aviso no celular.
-- Quando volta, outro aviso. A equipe vê só uma linha gentil (a função monta o texto).
-- Depende de: aquecer-conversas.sql (tarefas_srv_trava, tarefas.config 'cron') e migracao-cruzamento-copias-28-12.sql
-- (tarefas_srv_cron_valido). Usa tarefas.push e tarefas.pessoas (aparelhos e papel 'dono' do Carlos).
-- NÃO aplicar sem o OK do Carlos (sai pelo chat do projeto). Pode rodar de novo sem erro.
-- Sem nenhum dado de paciente, nome, telefone, chave ou link: só o nome do serviço, um código e a hora.

-- 1) Estado por serviço e por rotina
create table if not exists public.tarefas_srv_saude (
  servico text primary key,               -- kommo, faccia, ia, transcricao, rotina-aquecer, rotina-cruzar, rotina-descartar, rotina-lembrete-9h, rotina-lembrete-15h
  falhas integer not null default 0,      -- falhas seguidas (pedidos sem resposta boa)
  ultimo_ok timestamptz,                  -- último pedido que deu certo (para rotina: último batimento)
  ultimo_erro timestamptz,
  codigo text,                            -- só o código: 503, 401, rede, cota, sem rodar
  aviso_em timestamptz                    -- quando o aviso de "parou" saiu; vazio = está tudo bem
);
alter table public.tarefas_srv_saude enable row level security;  -- sem políticas: só service_role, via as funções abaixo
revoke all on public.tarefas_srv_saude from anon, authenticated;
grant select, insert, update, delete on public.tarefas_srv_saude to service_role;  -- tabela nova precisa de grant explícito neste banco

-- 2) Grava os eventos de um pedido de uma vez. Devolve as ações: 'falha' (3 seguidas, ou 1 no caso da rotina) e 'volta'.
--    p_eventos: [{"s":"kommo","ok":true}, {"s":"faccia","ok":false,"c":"503","lim":3}]
create or replace function public.tarefas_srv_saude_marcar(p_eventos jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  e jsonb;
  s text;
  ok boolean;
  lim integer;
  n integer;
  cod text;
  prev timestamptz;
  acoes jsonb := '[]'::jsonb;
begin
  for e in select value from jsonb_array_elements(coalesce(p_eventos, '[]'::jsonb)) loop
    s := left(coalesce(e->>'s', ''), 40);
    continue when s = '';
    ok := coalesce((e->>'ok')::boolean, false);
    lim := greatest(coalesce((e->>'lim')::integer, 3), 1);

    if ok then
      select aviso_em into prev from public.tarefas_srv_saude where servico = s for update;
      insert into public.tarefas_srv_saude (servico, falhas, ultimo_ok) values (s, 0, now())
      on conflict (servico) do update set falhas = 0, ultimo_ok = now(), codigo = null, aviso_em = null;
      if prev is not null then
        acoes := acoes || jsonb_build_object('servico', s, 'acao', 'volta');
      end if;
    else
      insert into public.tarefas_srv_saude as t (servico, falhas, ultimo_erro, codigo)
      values (s, 1, now(), left(coalesce(e->>'c', ''), 20))
      on conflict (servico) do update set falhas = t.falhas + 1, ultimo_erro = now(), codigo = excluded.codigo;
      select falhas, aviso_em, codigo into n, prev, cod from public.tarefas_srv_saude where servico = s;
      -- um aviso por problema: só quando cruza o limite e ainda não avisou
      if n >= lim and prev is null then
        update public.tarefas_srv_saude set aviso_em = now() where servico = s;
        acoes := acoes || jsonb_build_object('servico', s, 'acao', 'falha', 'codigo', coalesce(cod, ''));
      end if;
    end if;
  end loop;
  return acoes;
end $$;

-- 3) Serviços da equipe que estão fora agora (a função monta a linha gentil com a primeira da lista)
create or replace function public.tarefas_srv_saude_ativa()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(s.servico order by s.servico), '[]'::jsonb)
  from public.tarefas_srv_saude s
  where s.aviso_em is not null and s.servico in ('kommo', 'faccia', 'ia', 'transcricao');
$$;

-- 4) Rotinas que não bateram no prazo e ainda não avisaram. 20 min para a rotina de 5 em 5 min; 26 h para as diárias.
--    Só entra quem já bateu alguma vez (rotina nunca registrada não alarma).
create or replace function public.tarefas_srv_rotinas_paradas()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(s.servico order by s.servico), '[]'::jsonb)
  from public.tarefas_srv_saude s
  where s.servico like 'rotina-%' and s.ultimo_ok is not null and s.aviso_em is null
    and s.ultimo_ok < now() - case when s.servico = 'rotina-aquecer' then interval '20 minutes' else interval '26 hours' end;
$$;

-- 5) Aparelhos do Carlos (papel 'dono') para o push do aviso. Sem o segredo do cron: só service_role chama.
create or replace function public.tarefas_srv_push_dono()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'vapid_pub', (select v from tarefas.config where k = 'vapid_pub'),
    'vapid_priv', (select v from tarefas.config where k = 'vapid_priv'),
    'subs', coalesce((select jsonb_agg(s.sub)
      from tarefas.push s join tarefas.pessoas p on p.id = s.pessoa
      where p.ativo and p.papel = 'dono'), '[]'::jsonb));
$$;

-- Permissões: só o service_role (a Edge Function) chama estas funções
revoke all on function public.tarefas_srv_saude_marcar(jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_srv_saude_ativa() from public, anon, authenticated;
revoke all on function public.tarefas_srv_rotinas_paradas() from public, anon, authenticated;
revoke all on function public.tarefas_srv_push_dono() from public, anon, authenticated;
grant execute on function public.tarefas_srv_saude_marcar(jsonb) to service_role;
grant execute on function public.tarefas_srv_saude_ativa() to service_role;
grant execute on function public.tarefas_srv_rotinas_paradas() to service_role;
grant execute on function public.tarefas_srv_push_dono() to service_role;

-- 6) Vigia: a cada 15 min, pede à função que veja as rotinas paradas. Mesmo modelo das outras rotinas.
--    Se a própria função estiver fora do ar, este pedido também não chega: ver o aviso em pg_net (ver notas do PR).
select cron.schedule('kf-vigia', '*/15 * * * *', $c$ select net.http_post(url := 'https://jmaghjeoucunvidtqeke.supabase.co/functions/v1/kf-tarefas', headers := jsonb_build_object('Content-Type', 'application/json', 'x-kf-cron', (select v from tarefas.config where k = 'cron')), body := '{"acao":"vigiar"}'::jsonb, timeout_milliseconds := 30000) $c$);
