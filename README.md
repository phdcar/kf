# Plano do dia · Clínica KF

Página das tarefas diárias da Renata (comercial) e da Deise (recepção), com a visão do Carlos em tempo real.
Substitui os PDFs "Abertura do dia" e "Relatório 16h30".

- Abre no computador e no iPhone, sem instalar nada e sem conta. Cada pessoa tem um **link pessoal** (`?k=...`).
- Renata e Deise veem só a própria lista. O Carlos vê as três abas e o placar (feitas, adiadas, esquecidas).
- Tarefa feita fica no lugar, verde, com a hora. "Deixar para amanhã" pede o motivo em uma linha.
- Faixa "Antes de encerrar o dia": enquanto houver item obrigatório aberto, o dia aparece como não encerrado.
- A página relê o banco a cada 20 s (e ao voltar para a aba), sem recarregar: o que mudou acende por alguns segundos e
  o Carlos vê um aviso curto ("Renata fez 2"). Com um formulário aberto, os dados novos esperam ele fechar.
- Código novo chega sozinho: a página confere `version.json` a cada 3 min e abre a versão nova no mesmo lugar
  (aba, rolagem, cartões abertos). A cada mudança, subir `VERSAO` no `app.js` e o número em `version.json`.
- "Para consultar": pendências do Kommo (de cada uma: leads = Renata, pacientes = Deise; o Carlos vê todas) e a agenda
  do Faccia de hoje e dos próximos 7 dias. Só leitura: ninguém mexe na agenda pela página. Atualiza a cada 5 min.
- "Em alerta" junta os alertas do plano com as pendências do Kommo paradas há 3 dias ou mais.
- "Pergunte à IA": respostas prontas para objeções (`objecoes.js`) abrem na hora; o resto vai para a IA pelo servidor.
  Todo campo de texto tem microfone.

- **Fila do Carlos** (aba Avaliar): tudo o que a equipe deixou para ele avaliar (prioridade que baixou, mensagem com valor
  ou promessa, pedido de avaliação, reagendamento e nota). Concordo / Não concordo; o "não concordo" pede o porquê, que
  ela vê no cartão. Às 9h e às 15h chega um aviso à parte com a fila. SQL: `supabase/migracao-fila.sql`.

- **Adiar, reagendar ou criar nota**: volta amanhã, em 2 dias, em 1 semana ou na data do calendário (até 60 dias).
  No dia escolhido a tarefa entra em "Agora" como combinada para hoje, com o porquê e a nota. `tarefas.virar_dia()` roda
  sozinha às 5h05 (seg a sáb) e faz isso. "Combinadas para os próximos dias" mostra o que ainda vai voltar.
  SQL: `supabase/migracao-reagendar.sql` (depois de `migracao-fila.sql`).

- **Histórico por paciente**: tocar no nome abre o que foi feito, adiado, reagendado, desfeito e mudado nos últimos
  90 dias, em todas as listas, com quem, a hora e o porquê (e a avaliação do Carlos). De lá, "Abrir no Kommo".
  SQL: `supabase/migracao-historico.sql`.

- **Aviso quando a combinada volta**: no lembrete das 9h, quem tem tarefa adiada ou reagendada voltando hoje recebe
  um aviso à parte ("Voltam hoje · 2", com o nome abreviado e o porquê). SQL: `supabase/migracao-aviso.sql`.

## Privacidade
Este repositório é público e **não contém dado de paciente**. As tarefas ficam no Supabase, num schema
separado (`tarefas`) que a API não expõe. A página só chama `tarefas_abrir` e `tarefas_marcar`, e as duas
exigem a chave pessoal; o banco guarda apenas o hash da chave. Link vazado: trocar a chave (abaixo).

## Banco (Supabase)
`supabase/schema.sql` (pode rodar de novo sem erro). Funções para o Claude, fora da página:

- `tarefas.gravar_plano(jsonb)`: grava o plano do dia; rodar de novo atualiza sem apagar o que já foi marcado.
  Formato: `{"data":"AAAA-MM-DD","pessoas":{"renata":{"titulo","sub","dica":{t,no,yes},"alertas":[{n,x,c}],
  "grupos":[{"id","l","c","d","obrigatoria":bool,"it":[{"k","n","x","s","m","se","w","h","tags","i","nt"}]}]}}}`.
  O grupo com `"obrigatoria": true` vai para a faixa "Antes de encerrar o dia". Cores: red, lil, amb, grn, brn.
  Leads da Renata podem levar `"lead"` (#id do Kommo), `"obj"` (id de uma objeção de `objecoes.js`) e `"nota"`:
  `{"origem":"bio"|"patrocinado"|"indicacao"|"","interesse":0-40,"interesse_porque","ultima":"ISO da última mensagem dela",
  "bairro","casa":bool,"fora":bool,"adiou":bool,"freio":"Perfil errado"}`. A página soma a chance de agendar
  (origem até 20, interesse até 40, resposta até 25 contada ao vivo, bairro 🏠 15, adiou −15, mora fora −10, freio = 0),
  ordena por ela dentro de cada faixa e mostra a nota, o motivo e a quebra da objeção nos três tons da base.
- `tarefas.levar_pendentes(de, para)`: o que ficou aberto ou adiado vira "Atrasadas de ontem" (só equipe).
- `tarefas.nova_chave('renata'|'deise'|'carlos')`: gera chave nova e invalida o link antigo.

## Função no servidor (`supabase/functions/kf-tarefas`)
Edge Function com "Verify JWT" desligado; confere a chave pessoal no banco (`tarefas_srv_quem`). Lê Faccia
(`FACCIA_API_KEY`) e Kommo (`KOMMO_TOKEN`) só com GET, guarda 5 min em `tarefas.cache`, e chama a IA
(`ANTHROPIC_API_KEY`, limite de 80 perguntas por pessoa por dia). As chaves ficam nos segredos do Supabase, nunca aqui.

## Testar
`python3 -m http.server` nesta pasta e abrir com `?k=<chave>`.
