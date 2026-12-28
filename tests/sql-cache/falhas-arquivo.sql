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
  -- arquivo: listar, guardar, não duplicar, descartar só depois de 1 ano e remover só o que saiu
  delete from public.tarefas_srv_audios where talk_id in (900, 901, 902, 903);
  delete from public.tarefas_srv_conversas where talk_id in (900, 901);
  insert into public.tarefas_srv_conversas (talk_id, msg_id, quem, texto) values (900, 'm1', 'paciente', 'texto da conversa 900'), (901, 'm2', 'paciente', 'outra conversa');
  perform public.tarefas_srv_audios_guardar('a1', 900, '2026-12-01/900/a1', 'oi', extract(epoch from now())::bigint);
  perform public.tarefas_srv_audios_guardar('a2', 900, '2026-12-01/900/a2', null, extract(epoch from now())::bigint);
  perform public.tarefas_srv_audios_guardar('a1', 900, '2026-12-01/900/a1', 'nao troca', extract(epoch from now())::bigint);
  perform public.tarefas_srv_audios_guardar('a3', 901, '2026-12-01/901/a3', null, extract(epoch from now())::bigint);
  perform public.tarefas_srv_audios_guardar('velho', 902, '2025-11-01/902/velho', null, extract(epoch from now() - interval '400 days')::bigint);
  perform public.tarefas_srv_audios_guardar('quase', 903, '2026-03-01/903/quase', null, extract(epoch from now() - interval '300 days')::bigint);
  assert (select texto from public.tarefas_srv_audios where msg_id = 'a1') = 'oi', 'texto não é trocado por outro';
  assert (select count(*) from public.tarefas_srv_audios where msg_id = 'a1') = 1, 'não duplica';
  assert (select count(*) from public.tarefas_srv_audios_existentes(array['a1', 'x'])) = 1, 'existentes';
  assert (select count(*) from public.tarefas_srv_audios_da_conversa(900)) = 2, 'lista a conversa 900';
  assert (select count(*) from public.tarefas_srv_audios_vencidos(365)) = 1, 'vencido só o de 400 dias';
  assert (select count(*) from public.tarefas_srv_audios) = 5, 'listar não apaga nada';
  assert public.tarefas_srv_audios_remover(array['velho']) = 1, 'remove o vencido';
  assert (select count(*) from public.tarefas_srv_audios where msg_id = 'velho') = 0, 'velho saiu';
  assert public.tarefas_srv_conversas_apagar(900) = 1, 'apaga o cache da 900';
  assert not exists (select 1 from public.tarefas_srv_conversas where talk_id = 900), 'cache da 900 apagado';
  assert exists (select 1 from public.tarefas_srv_conversas where talk_id = 901), 'cache da 901 fica';
  assert not has_function_privilege('anon', 'public.tarefas_srv_audios_remover(text[])', 'execute'), 'anon não remove';
  assert not has_function_privilege('anon', 'public.tarefas_srv_audios_guardar(text, bigint, text, text, bigint)', 'execute'), 'anon não guarda';
  raise notice 'arquivo: ok';
end $$;
