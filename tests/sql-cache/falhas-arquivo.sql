-- Testes das migrações de 28/12 (falhas por conversa e arquivo dos áudios). Rodar depois de stubs.sql e das migrações.
-- Cada verificação falha com RAISE se o resultado não bater.
do $$ begin
  delete from public.tarefas_srv_falhas where talk_id = 42;  -- idempotente
  -- falhas: conta seguidas, zera
  assert public.tarefas_srv_falhas_registrar(42, false) = 1, 'primeira falha';
  assert public.tarefas_srv_falhas_registrar(42, false) = 2, 'segunda falha';
  assert public.tarefas_srv_falhas_registrar(42, false) = 3, 'terceira falha';
  assert public.tarefas_srv_falhas_registrar(42, true) = 0, 'zerar';
  assert not exists (select 1 from public.tarefas_srv_falhas where talk_id = 42), 'linha apagada ao zerar';
  assert public.tarefas_srv_falhas_registrar(42, false) = 1, 'recomeça do 1 depois de zerar';
  assert has_function_privilege('service_role', 'public.tarefas_srv_falhas_registrar(bigint, boolean)', 'execute'), 'service_role executa';
  assert not has_function_privilege('anon', 'public.tarefas_srv_falhas_registrar(bigint, boolean)', 'execute'), 'anon não executa';
  assert not has_function_privilege('authenticated', 'public.tarefas_srv_falhas_registrar(bigint, boolean)', 'execute'), 'authenticated não executa';
  raise notice 'falhas: ok';
end $$;

do $$ begin
  -- arquivo (28/12): fila, desistência com motivo, concluir, completar texto do cache, excluir conversa
  delete from public.tarefas_srv_arquivo_fila; delete from public.tarefas_srv_audios; delete from public.tarefas_srv_conversas_excluidas;  -- banco de teste: começa limpo
  delete from public.tarefas_srv_audios where talk_id in (900, 901, 902, 903, 904);
  delete from public.tarefas_srv_arquivo_fila where talk_id in (900, 901, 902, 903, 904);
  delete from public.tarefas_srv_conversas_excluidas where talk_id in (900, 904);
  delete from public.tarefas_srv_conversas where talk_id in (900, 901);
  insert into public.tarefas_srv_conversas (talk_id, msg_id, quem, texto) values (900, 'm1', 'paciente', 'texto da conversa 900'), (901, 'm2', 'paciente', 'outra conversa');
  assert public.tarefas_srv_arquivo_enfileirar('[{"msg_id":"f1","talk_id":900,"criado":1767000000},{"msg_id":"f2","talk_id":900,"criado":1767000100},{"msg_id":"f3","talk_id":901,"criado":1767000200}]'::jsonb) = 3, 'enfileira 3';
  assert public.tarefas_srv_arquivo_enfileirar('[{"msg_id":"f1","talk_id":900,"criado":1767000000}]'::jsonb) = 0, 'não duplica na fila';
  assert (select msg_id from public.tarefas_srv_arquivo_proximos(1)) = 'f1', 'o mais antigo primeiro';
  perform public.tarefas_srv_arquivo_concluir('f1', 900, '2025-12-29/900/f1', null, 1767000000);
  assert not exists (select 1 from public.tarefas_srv_arquivo_fila where msg_id = 'f1'), 'concluído sai da fila';
  assert public.tarefas_srv_audios_completar_texto() = 0, 'sem cache não completa';
  insert into public.tarefas_srv_conversas (talk_id, msg_id, quem, texto) values (900, 'f1', 'paciente', 'oi, quero saber');
  assert public.tarefas_srv_audios_completar_texto() = 1, 'completa do cache depois que o texto aparece';
  assert (select texto from public.tarefas_srv_audios where msg_id = 'f1') = 'oi, quero saber', 'texto completo';
  assert public.tarefas_srv_arquivo_falhou('f2', 'upload') = 1, 'primeira falha';
  assert public.tarefas_srv_arquivo_falhou('f2', 'upload') = 2, 'segunda falha';
  perform public.tarefas_srv_arquivo_falhou('f2', 'upload');
  perform public.tarefas_srv_arquivo_falhou('f2', 'upload');
  assert public.tarefas_srv_arquivo_falhou('f2', 'upload') = 5, 'quinta falha';
  assert (select motivo from public.tarefas_srv_arquivo_fila where msg_id = 'f2') = 'upload', 'desiste com motivo';
  assert not exists (select 1 from public.tarefas_srv_arquivo_proximos(10) where msg_id = 'f2'), 'desistido não volta à lista';
  assert public.tarefas_srv_audios_remover(array['nao-existe']) = 0, 'remover de id inexistente';
  assert public.tarefas_srv_conversa_excluir(900) >= 1, 'excluir conversa apaga o cache';
  assert exists (select 1 from public.tarefas_srv_conversas_excluidas where talk_id = 900), 'conversa excluída';
  assert not exists (select 1 from public.tarefas_srv_arquivo_fila where talk_id = 900), 'excluir tira a fila da conversa';
  assert public.tarefas_srv_arquivo_enfileirar('[{"msg_id":"f9","talk_id":900,"criado":1767000900}]'::jsonb) = 0, 'conversa excluída não entra na fila';
  assert (select count(*) from public.tarefas_srv_conversas_excluidas_lista() x where x = 900) = 1, 'lista de excluídas';
  assert not has_function_privilege('anon', 'public.tarefas_srv_arquivo_enfileirar(jsonb)', 'execute'), 'anon não enfileira';
  assert not has_function_privilege('anon', 'public.tarefas_srv_audios_remover(text[])', 'execute'), 'anon não remove';
  raise notice 'arquivo: ok';
end $$;

do $$ begin
  -- texto em nova tentativa, desistência imediata com motivo
  delete from public.tarefas_srv_audios where talk_id = 910;
  delete from public.tarefas_srv_arquivo_fila where talk_id = 910;
  perform public.tarefas_srv_arquivo_concluir('t1', 910, '2026-12-01/910/t1', null, extract(epoch from now())::bigint);
  assert (select count(*) from public.tarefas_srv_audios_sem_texto(10) where msg_id = 't1') = 1, 'sem texto aparece para tentar';
  assert public.tarefas_srv_audios_texto('t1', null) = 1, 'tentativa sem texto conta';
  assert public.tarefas_srv_audios_texto('t1', 'olá') = 1, 'com texto, grava';
  assert (select texto from public.tarefas_srv_audios where msg_id = 't1') = 'olá', 'texto gravado';
  assert not exists (select 1 from public.tarefas_srv_audios_sem_texto(10) where msg_id = 't1'), 'com texto sai da lista';
  perform public.tarefas_srv_arquivo_concluir('t2', 910, '2026-12-01/910/t2', null, extract(epoch from now())::bigint);
  perform public.tarefas_srv_audios_texto('t2', null); perform public.tarefas_srv_audios_texto('t2', null);
  perform public.tarefas_srv_audios_texto('t2', null); perform public.tarefas_srv_audios_texto('t2', null);
  perform public.tarefas_srv_audios_texto('t2', null);
  assert not exists (select 1 from public.tarefas_srv_audios_sem_texto(10) where msg_id = 't2'), 'cinco tentativas param';
  perform public.tarefas_srv_arquivo_enfileirar('[{"msg_id":"g1","talk_id":910,"criado":1767000000}]'::jsonb);
  perform public.tarefas_srv_arquivo_desistir('g1', 'áudio acima de 5 MB');
  assert (select motivo from public.tarefas_srv_arquivo_fila where msg_id = 'g1') = 'áudio acima de 5 MB', 'desiste com motivo';
  assert not exists (select 1 from public.tarefas_srv_arquivo_proximos(10) where msg_id = 'g1'), 'desistido sai da lista';
  raise notice 'texto: ok';
end $$;

do $$ begin
  -- espera entre tentativas (5 min, 1 h, 6 h, 24 h, 72 h): a fila não repete antes da hora
  delete from public.tarefas_srv_arquivo_fila where talk_id = 920;
  delete from public.tarefas_srv_audios where talk_id = 920;
  perform public.tarefas_srv_arquivo_enfileirar('[{"msg_id":"h1","talk_id":920,"criado":1767000000}]'::jsonb);
  assert public.tarefas_srv_arquivo_falhou('h1', 'upload 500') = 1, 'primeira falha';
  assert not exists (select 1 from public.tarefas_srv_arquivo_proximos(10) where msg_id = 'h1'), 'logo depois da falha, espera';
  update public.tarefas_srv_arquivo_fila set visto = now() - interval '6 minutes' where msg_id = 'h1';
  assert exists (select 1 from public.tarefas_srv_arquivo_proximos(10) where msg_id = 'h1'), 'passados 5 min, tenta de novo';
  assert public.tarefas_srv_espera_minutos(2) = 60 and public.tarefas_srv_espera_minutos(3) = 360 and public.tarefas_srv_espera_minutos(4) = 1440 and public.tarefas_srv_espera_minutos(5) = 4320, 'esperas';
  -- texto: também espaçado
  perform public.tarefas_srv_arquivo_concluir('h2', 920, '2026-12-01/920/h2', null, extract(epoch from now())::bigint);
  assert public.tarefas_srv_audios_texto('h2', null) = 1, 'primeira tentativa de texto';
  assert not exists (select 1 from public.tarefas_srv_audios_sem_texto(10) where msg_id = 'h2'), 'texto espera';
  update public.tarefas_srv_audios set visto_texto = now() - interval '6 minutes' where msg_id = 'h2';
  assert exists (select 1 from public.tarefas_srv_audios_sem_texto(10) where msg_id = 'h2'), 'texto tenta de novo depois da espera';
  -- conversa excluída não volta ao cache, por nenhum caminho
  delete from public.tarefas_srv_conversas where talk_id in (921, 922);
  delete from public.tarefas_srv_conversas_excluidas where talk_id = 921;
  perform public.tarefas_srv_conversa_excluir(921);
  insert into public.tarefas_srv_conversas (talk_id, msg_id, quem, texto) values (921, 'x1', 'paciente', 'não pode entrar');
  assert not exists (select 1 from public.tarefas_srv_conversas where talk_id = 921), 'insert de conversa excluída é recusado';
  insert into public.tarefas_srv_conversas (talk_id, msg_id, quem, texto) values (922, 'x2', 'paciente', 'pode entrar');
  assert exists (select 1 from public.tarefas_srv_conversas where talk_id = 922), 'conversa normal grava';
  update public.tarefas_srv_conversas set texto = 'tentativa' where talk_id = 922;
  assert (select texto from public.tarefas_srv_conversas where talk_id = 922) = 'tentativa', 'update de conversa normal grava';
  raise notice 'espera e barreira: ok';
end $$;
