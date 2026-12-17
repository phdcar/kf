-- Aba da Daisy (Carlos, 17/12): mesma configuração da Isis. A Daisy é a responsável pelo atendimento no campo
-- "Responsável pelo atendimento" do Kommo (etapa Venda), junto com a Renata e a Isis. Não confundir com a Deise.
-- Só cria a pessoa. A chave pessoal sai de tarefas.nova_chave('daisy') e vai só para o Carlos (nunca no repositório).
-- Pode rodar de novo sem erro. Não mexe em Kommo nem no Faccia.
insert into tarefas.pessoas (id, nome, papel, ordem) values ('daisy', 'Daisy', 'equipe', 5)
on conflict (id) do nothing;
