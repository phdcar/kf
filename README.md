# Plano do dia · Clínica KF

Página das tarefas diárias da Renata (comercial) e da Deise (recepção), com a visão do Carlos em tempo real.
Substitui os PDFs "Abertura do dia" e "Relatório 16h30".

- Abre no computador e no iPhone, sem instalar nada e sem conta. Cada pessoa tem um **link pessoal** (`?k=...`).
- Renata e Deise veem só a própria lista. O Carlos vê as três abas e o placar (feitas, adiadas, esquecidas).
- Tarefa feita fica no lugar, verde, com a hora. "Deixar para amanhã" pede o motivo em uma linha.
- Faixa "Antes de encerrar o dia": enquanto houver item obrigatório aberto, o dia aparece como não encerrado.
- A página relê o banco a cada 20 s (e ao voltar para a aba).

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
- `tarefas.levar_pendentes(de, para)`: o que ficou aberto ou adiado vira "Atrasadas de ontem" (só equipe).
- `tarefas.nova_chave('renata'|'deise'|'carlos')`: gera chave nova e invalida o link antigo.

## Testar
`python3 -m http.server` nesta pasta e abrir com `?k=<chave>`.
