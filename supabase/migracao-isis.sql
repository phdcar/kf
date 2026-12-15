-- Aba da Isis (Carlos, 15/12): a Isis tem a mesma posição da Renata no atendimento de leads
-- (campo "Responsável pelo atendimento" na etapa Venda: Daisy, Renata e Isis). Não confundir Daisy com Deise.
-- Só cria a pessoa. A chave pessoal sai de tarefas.nova_chave('isis') e vai só para o Carlos (nunca no repositório).
-- Pode rodar de novo sem erro. Não mexe em Kommo nem no Faccia.
insert into tarefas.pessoas (id, nome, papel, ordem) values ('isis', 'Isis', 'equipe', 4)
on conflict (id) do nothing;
