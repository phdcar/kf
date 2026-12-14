// Como conduzir o lead (Carlos, 14/12: "Pode fazer"). Quadro fixo na aba da Renata, com a skill cadencias-kf.
// Base: 198 conversas do Kommo que agendaram e 420 perdidas (jun a dez/2026), cruzadas com os orçamentos do Faccia.
// São padrões, sem nenhum dado de paciente. Textos revisados com a Humanizer.
window.CADENCIA = {
  regras: [
    { curta: 'Responda em minutos', x: 'Quem agendou teve a primeira resposta em 1,6 min (mediana); nas perdidas, 49 min. Até 5 min agenda perto de 7%; depois de 1 hora, perto de 2%.' },
    { curta: 'Ofereça dois horários', x: 'Dia e hora concretos, duas opções. Quem conversou e recebeu horário agendou perto de 18%; sem horário, perto de 2%.' },
    { curta: 'Reserve a vaga com o Pix', x: '"Já deixei a vaga reservada para você", seguido do Pix. Apareceu em 64% das que agendaram e 23% das perdidas.' },
    { curta: 'Valor da consulta cedo', x: 'Quando ela perguntar, diga o valor da consulta com o que ela entrega (1h30 com a Dra., avaliação completa, plano feito para ela) e já ofereça os dois horários. Nas que agendaram, o valor veio por volta da 6ª mensagem dela; nas perdidas, da 9ª.' },
    { curta: 'Termine sempre com pergunta', x: 'A conversa morre quando ela responde "ok" ou "obrigada" e a mensagem seguinte não pergunta nada (32% das perdidas). "Depois" sem data também esfria: proponha dia e hora.' },
  ],
  perguntas: [
    'Qual desses dois horários fica mais confortável para você: [dia A] ou [dia B]?',
    'Podemos confirmar?',
    'Posso verificar a disponibilidade para agendamento?',
    'Posso manter sua vaga no dia [dia] às [hora]?',
    'O que mais te incomoda quando você se olha hoje?',
    'Tem alguma data ou evento em mente?',
  ],
  esfria: [
    'Ela responde curto e ninguém faz a próxima pergunta.',
    'Ela escreve por último e fica sem resposta (19% das perdidas).',
    'Recebe o valor sem horário junto e some.',
    'Diz "vou pensar" ou "depois" e não sai uma data.',
    'Perguntas de roteiro em bloco, como pedir foto do rosto ou "agora é o seu melhor momento?", aparecem quase só nas perdidas. Uma pergunta por vez, depois de responder ao que ela disse.',
  ],
  ticket: 'Para o tratamento maior: mostre casos parecidos antes de falar de dinheiro (44% de quem fechou acima de R$ 10 mil viu casos, contra 24% no ticket médio). Quem pergunta preço logo tende a gastar menos; responda o valor da consulta sem rodeio e deixe o tratamento para a Dra. na consulta.',
};
