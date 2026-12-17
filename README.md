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
- Objeções (v45, Carlos, 14/12: "Corrija as objeções"): desconto a equipe passa sozinha, 8% à vista ou até 12x no cartão, nunca "vou ver com a doutora" (regra de 01/12). A consulta de R$ 300 entra no tratamento completo e não abate de procedimento avulso (regra de 04/12). As mesmas regras foram para o `REGRAS` da Edge Function, que só valem depois de publicar a função.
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

- **Ideias de gancho** (v39, Carlos, 11/12): tocar no nome de uma paciente traz, no topo do histórico, três jeitos de puxar a
  conversa, como na Abertura do Dia, cada um com a mensagem pronta para copiar e "Outras ideias". Usa a ação `ia` que já existe
  na função `kf-tarefas` (conta no limite diário de cada pessoa) e guarda as ideias no aparelho até o fim do dia. Abre sozinho
  quando a paciente está aberta na lista de quem toca; nos outros casos, um botão "Criar ganchos".

- **Aviso ao vivo** (v40, Carlos, 11/12): quando uma paciente da pessoa escreve e ainda não teve resposta, aparece um aviso
  fixo no topo do aplicativo, com um contador dos 15 minutos, o nome, "Responda até as HH:MM" e o botão "Responder" (abre no
  Kommo). Passados os 15 minutos, fica vermelho ("Sem resposta há X min"); some depois de 2 h, quando a pendência já está nas
  listas. Tocar no aviso abre "Responder agora". O título da aba mostra quantas esperam. Só lê os sinais do Kommo que a função
  já traz (atraso de até uns 4 min: cache de 2 min + leitura a cada 2 min); nada muda no Kommo nem no servidor.
- **Feito sozinho** (v41, Carlos, 11/12): o cartão fica verde quando o Kommo mostra que a mensagem saiu, sem ninguém marcar.
  A cada leitura dos sinais (uns 2 min), a função `kf-tarefas` olha as mensagens que saíram hoje e marca como feita a tarefa
  aberta da paciente, com a hora da primeira mensagem e `marcado_por = 'Kommo'`. Casa pelo lead quando o cartão tem lead e,
  sem lead, pelo nome (iguais, sem acento; "Nome S." aceita o sobrenome com S), só quando há uma única conversa que bate.
  Conta só mensagem escrita dentro do Kommo: na API do Kommo, robô e mensagem mandada pelo celular aparecem iguais (sem autor),
  então esses não marcam. Cartão desfeito à mão nunca volta a ser marcado sozinho. No cartão: "✓ HH:MM · pelo Kommo"; aviso
  "o Kommo marcou N como feitas". Do Kommo, só leitura (eventos, leads, contatos); nada muda lá. SQL:
  `supabase/migracao-feito-sozinho.sql` (duas funções, só para a função do servidor).
- **Tela única** (v42, Carlos, 11/12): a aba Hoje vira um painel único. No alto, o cartão do dia (anel de feitas, a frase do
- **Barra parada, radar e ordem dos quadros** (v43, Carlos, 11/12): a página rola dentro do body e não na janela, então o Safari do iOS 26 não encolhe a barra de endereço e a barra das abas fica parada no pé da tela. O quadro Esperando ganha as duas ondas de radar enquanto alguém espera resposta (vermelhas com espera de 2h ou mais, amarelas antes disso). Os quadros se ordenam por urgência: primeiro os vermelhos, depois os amarelos, depois o resto; no empate, Esperando, Radar, Atrasadas, Para hoje, Meu dia, Avaliar, Agenda, Equipe, Na clínica e Vem por aí.
  dia e uma linha das 8h às 19h com a hora de cada marcação), depois a próxima tarefa e seis quadros de vidro. Equipe:
  Esperando, Atrasadas, Para hoje, Radar, Agenda (vira "Confirmar" quando a Deise tem horários a confirmar) e Vem por aí.
  Carlos: Avaliar, Radar, Esperando, Equipe, Meu dia e Na clínica. Cada quadro mostra até 4 nomes; tocar abre a lista inteira
  numa folha, com tudo o que já existia (marcar, adiar, mudar, transferir, desfazer, IA). Tocar em quem espera resposta abre a
  ficha com "Respostas para mandar agora": 3 sugestões da IA feitas com a hora e a etapa do Kommo (a IA não lê a mensagem
  dela; para isso, colar em Perguntar à IA). "Esperando" fica na ordem de quem escreveu por último. Só muda o app; nada no
  Kommo nem no servidor.
- **Como conduzir o lead** (v44, Carlos, 14/12: "Pode fazer"): quadro fixo na aba da Renata com as cinco regras da skill
  cadencias-kf (responder em minutos, dois horários, vaga reservada com o Pix, valor da consulta cedo, terminar sempre com
  pergunta), as perguntas que mais fecham (com Copiar), onde o lead esfria e o que ajuda no ticket alto. O texto fica em
  `cadencia.js`, sem dado de paciente. As sugestões da IA para leads ("Respostas para mandar agora" e "Ideias de gancho")
  recebem as mesmas regras. Só muda o app; nada no Kommo nem no servidor.
- **Mensagem de erro da IA** (v40): quando a falha é no servidor (por exemplo, chave da IA recusada), o app não manda mais
  "conferir a internet"; diz que a IA está fora do ar e, para o Carlos, que a chave no Supabase precisa ser conferida.

- **Deise: pacientes da casa** (Carlos, 10/12: "Renata lida com leads, Deise com pacientes da casa, recorrência, rechamada").
  Tudo o que a Renata tem (marcar e desfazer, adiar/reagendar com calendário e nota, histórico, lista ao vivo, fila do Carlos,
  aviso das 9h e volta sozinha) vale igual para a Deise. A diferença está na ordem e no cartão: confirmações > Comece por aqui >
  retorno > recorrência > rechamada > resgate > o resto, e dentro de cada um a **chance de voltar** (momento do retorno até 35,
  visitas até 20, saldo 20 ou orçamento aprovado 15, resposta até 15, bairro 🏠 10; freio = 0). O cartão mostra o tipo e a linha
  do Faccia (última visita, visitas, procedimento). Ao reagendar ela vê a agenda do Faccia daquele dia (só leitura, até 7 dias)
  e pode deixar um horário para sugerir à paciente, que volta na nota; no resgate, sem horário nem preço. O histórico mostra o
  que está marcado no Faccia para ela. Itens da Deise podem levar `"casa"`: `{"tipo":"retorno"|"recorrencia"|"rechamada"|"resgate",
  "procedimento","ultima":"AAAA-MM-DD","visitas","intervalo":dias,"saldo":bool,"orcamento":bool,"respondeu":"ISO","bairro",
  "casa_bairro":bool,"freio"}`. Sem `casa`, o tipo sai do grupo (acompanhar = retorno, reativar = resgate) ou do texto.

- **Mandar paciente entre Renata e Deise** (Carlos, 10/12). Em cada cartão aberto da equipe, "Mandar para a Deise" (ou para a
  Renata), com o porquê obrigatório e motivos rápidos. O cartão sai da lista de quem mandou (que vê "Mandadas hoje") e entra em
  "Recebidas" na de quem recebeu, com quem mandou, a hora e o porquê; fica no histórico da paciente. Regra: Renata = leads; Deise =
  pacientes da casa. No cartão, o botão é discreto, no canto direito da linha: ícone de troca e o nome de quem recebe ("⇄ Deise"), 11/12. Só troca de lista: nada no Kommo nem na agenda do Faccia. Registro em `tarefas.ajustes` (campo `pessoa`).
  SQL: `supabase/migracao-mandar.sql`.

- **Aviso quando a combinada volta** (v24, Carlos, 10/12; devolvido na v46 depois de se perder no merge do PR 45): no lembrete das 9h,
  quem tem tarefa adiada ou reagendada voltando hoje recebe um aviso à parte ("Voltam hoje · 2", com o nome abreviado e o porquê).
  SQL: `supabase/migracao-aviso.sql`.

## Privacidade
Este repositório é público e **não contém dado de paciente**. As tarefas ficam no Supabase, num schema
separado (`tarefas`) que a API não expõe. A página só chama `tarefas_abrir` e `tarefas_marcar`, e as duas
exigem a chave pessoal; o banco guarda apenas o hash da chave. Link vazado: trocar a chave (abaixo).

## Banco (Supabase)
`supabase/schema.sql` (pode rodar de novo sem erro). Funções para o Claude, fora da página:

- `tarefas.gravar_plano(jsonb)`: grava o plano do dia; rodar de novo atualiza sem apagar o que já foi marcado.
  Formato: `{"data":"AAAA-MM-DD","pessoas":{"renata":{"titulo","sub","dica":{t,no,yes},"alertas":[{n,x,c,k?}],
  "grupos":[{"id","l","c","d","obrigatoria":bool,"it":[{"k","n","x","s","m","se","w","h","tags","i","nt"}]}]}}}`.
  Um alerta com `"k"` (chave de uma tarefa do plano) sai de "Em alerta" sozinho quando essa tarefa é feita.
  O grupo com `"obrigatoria": true` vai para a faixa "Antes de encerrar o dia". Cores: red, lil, amb, grn, brn.
  Leads da Renata podem levar `"lead"` (#id do Kommo), `"obj"` (id de uma objeção de `objecoes.js`) e `"nota"`:
  `{"origem":"bio"|"patrocinado"|"indicacao"|"","interesse":0-40,"interesse_porque","ultima":"ISO da última mensagem dela",
  "bairro","casa":bool,"fora":bool,"adiou":bool,"freio":"Perfil errado"}`. A página soma a chance de agendar
  (origem até 20, interesse até 40, resposta até 25 contada ao vivo, bairro 🏠 15, adiou −15, mora fora −10, freio = 0),
  ordena por ela dentro de cada faixa e mostra a nota, o motivo e a quebra da objeção nos três tons da base.
  As mensagens `m` dos leads da Renata seguem a skill cadencias-kf: responder ao que ela disse, uma pergunta aberta,
  dois horários concretos quando ela já mostrou interesse, vaga reservada com o Pix e sempre terminar em pergunta.
- `tarefas.levar_pendentes(de, para)`: o que ficou aberto ou adiado vira "Atrasadas de ontem" (só equipe).
- `tarefas.nova_chave('isis'|'daisy'|'renata'|'deise'|'carlos')`: gera chave nova e invalida o link antigo.

## Função no servidor (`supabase/functions/kf-tarefas`)
Edge Function com "Verify JWT" desligado; confere a chave pessoal no banco (`tarefas_srv_quem`). Lê Faccia
(`FACCIA_API_KEY`) e Kommo (`KOMMO_TOKEN`) só com GET, guarda 5 min em `tarefas.cache`, e chama a IA
(`ANTHROPIC_API_KEY`, limite de 80 perguntas por pessoa por dia). As chaves ficam nos segredos do Supabase, nunca aqui.

## Testar
`python3 -m http.server` nesta pasta e abrir com `?k=<chave>`.

- **Interface mais limpa** (Carlos, 10/12: "faça 1, 3, 4 e 5"). Só tela, sem mudar regras nem banco (versão 28).
  - Topo: uma frase no lugar do anel e dos contadores ("1 atrasada, 2 esperando resposta e 6 para fazer. 1 feita.").
    Cada número leva à sua seção; só o que é urgente fica em vermelho.
  - Cartão: **Copiar mensagem**, **Abrir no Kommo** e **Feito** ficam sempre à vista, sem abrir o cartão.
  - **Uma por vez** (no cartão Próxima): mostra uma tarefa por vez, na ordem da lista, com Anterior e Próxima e
    "‹ Lista" para voltar. Feito ou Adiar passa para a próxima sozinho.
  - Adiar, Mudar, Desfazer, "por que mudou" e o histórico da paciente abrem numa **gaveta lateral** por cima da lista.

- **Aba da Isis** (Carlos, 15/12): mesmas funções da Renata (leads, respostas, como conduzir o lead, mandar e receber pacientes). Ela tem a mesma posição no atendimento de leads. Para ativar: aplicar `supabase/migracao-isis.sql` e gerar o link com `tarefas.nova_chave('isis')`, enviado só ao Carlos. A Daisy (responsável pelo atendimento no Kommo) não é a Deise.
- **Aba da Daisy** (Carlos, 17/12): mesma configuração da Isis (leads, respostas, como conduzir o lead, mandar e receber pacientes). Para ativar: aplicar `supabase/migracao-daisy.sql`; a chave `tarefas.nova_chave('daisy')` só vai ao Carlos. Quem decide o dono no Kommo é o campo "Responsável pelo atendimento" (Daisy, Renata ou Isis); a regra do funil não mudou.
