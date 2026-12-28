\set ON_ERROR_STOP 1
-- 1. limite de 4000 aceito; 4001 recusado
insert into public.tarefas_srv_conversas (talk_id, msg_id, quem, texto) values (1, 'a', 'paciente', repeat('x', 4000));
select 'ok gravou 4000' as teste, length(texto) from public.tarefas_srv_conversas where msg_id = 'a';
\set ON_ERROR_STOP 0
insert into public.tarefas_srv_conversas (talk_id, msg_id, quem, texto) values (1, 'b', 'paciente', repeat('x', 4001));
\set ON_ERROR_STOP 1
-- 2. limpeza: linha de 8 dias sai, linha de hoje fica
insert into public.tarefas_srv_conversas (talk_id, msg_id, quem, texto, criado_em) values (2, 'velha', 'equipe', 'antiga', now() - interval '8 days');
insert into public.tarefas_srv_conversas (talk_id, msg_id, quem, texto) values (2, 'nova', 'equipe', 'de hoje');
select 'limpeza apagou' as teste, public.tarefas_srv_conversas_limpar() as apagadas;
select 'restaram' as teste, msg_id from public.tarefas_srv_conversas where talk_id = 2 order by msg_id;
-- 3. trava: pega, nega a segunda, solta, pega de novo, vence por prazo
select 'trava 1a' as teste, public.tarefas_srv_trava_pegar('aquecer', 240) as resultado;
select 'trava 2a (deve ser false)' as teste, public.tarefas_srv_trava_pegar('aquecer', 240) as resultado;
select 'trava soltar' as teste, public.tarefas_srv_trava_soltar('aquecer', 0) is null as ok;
select 'trava 3a (deve ser true)' as teste, public.tarefas_srv_trava_pegar('aquecer', 240) as resultado;
update public.tarefas_srv_trava set ate = now() - interval '1 second' where nome = 'aquecer';
select 'trava vencida (deve ser true)' as teste, public.tarefas_srv_trava_pegar('aquecer', 240) as resultado;
-- 4. ponto: zero não avança; valor avança
select 'ponto inicial' as teste, public.tarefas_srv_trava_visto('aquecer') as visto;
select public.tarefas_srv_trava_soltar('aquecer', 1234);
select 'ponto gravado' as teste, public.tarefas_srv_trava_visto('aquecer') as visto;
select public.tarefas_srv_trava_soltar('aquecer', 0);
select 'ponto zero não apaga' as teste, public.tarefas_srv_trava_visto('aquecer') as visto;
-- 5. acesso: anon e authenticated não leem as tabelas nem chamam funções
set role anon;
\set ON_ERROR_STOP 0
select 'anon lê conversas (deve falhar)' as teste, count(*) from public.tarefas_srv_conversas;
select 'anon lê trava (deve falhar)' as teste, count(*) from public.tarefas_srv_trava;
select 'anon chama trava (deve falhar)' as teste, public.tarefas_srv_trava_pegar('x', 30);
set role authenticated;
select 'authenticated lê conversas (deve falhar)' as teste, count(*) from public.tarefas_srv_conversas;
reset role;
set role service_role;
select 'service_role lê conversas' as teste, count(*) from public.tarefas_srv_conversas;
