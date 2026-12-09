// Dados de EXEMPLO (pacientes fictícias). Na versão real, vêm do Faccia, do Kommo (Windsor) e do WEsthetics.
window.DEMO = {
  pessoas: [
    {
      id: 'renata', nome: 'Renata', papel: 'equipe',
      sub: 'Três pessoas não podem esperar. Comece por elas.',
      tarefas: [
        { id: 1, nivel: 'agora', n: 'Juliana', x: 'Lead nova do Instagram, escreveu às 9h12', prazo: 'até 9h27',
          tags: [['Lead nova', 'lil'], ['Preenchimento labial', 'brn']],
          s: '“Oi, queria saber sobre preenchimento labial”',
          m: 'Juliana, que bom ter você por aqui 🌷\nA Dra. Kamila olha cada rosto antes de indicar qualquer coisa. Posso te contar como é a consulta?',
          se: [['Quanto custa?', 'O valor depende do que a Dra. Kamila indicar para o seu rosto, por isso tudo começa na consulta. Quer que eu veja os horários desta semana?'],
               ['Só estou pesquisando.', 'Fique à vontade 🌷 O que mais você quer entender antes de decidir?']] },
        { id: 2, nivel: 'agora', n: 'Patrícia', x: 'Pagou a consulta ontem e ainda não tem data', prazo: 'até 11h',
          tags: [['Pagou', 'grn']],
          m: 'Patrícia, recebi seu pagamento, obrigada 🌷\nTenho terça às 10h ou quinta às 15h com a Dra. Kamila. Qual fica melhor para você?',
          nt: 'Marque no Faccia antes de responder, para não oferecer horário que já foi.' },
        { id: 3, nivel: 'agora', n: 'Fernanda', x: 'Primeira consulta amanhã às 10h, sem confirmação', prazo: 'até 15h', ontem: true,
          m: 'Fernanda, amanhã é o seu dia 🌷\nA Dra. Kamila te espera às 10h. Me confirma aqui com um “sim”?',
          se: [['Não vou conseguir ir.', 'Que pena, mas a gente resolve 🌷 Qual dia da próxima semana é melhor para você?']] },
        { id: 4, nivel: 'hoje', n: 'Marina', x: 'Pediu para pensar e combinou falar hoje', prazo: 'hoje',
          s: '“Vou ver com meu marido e te falo quinta”',
          m: 'Marina, tudo bem por aí? 🌷\nFicou alguma dúvida que eu possa responder para vocês dois?',
          se: [['Ainda estou pensando.', 'Claro, a decisão é sua. O que pesa mais para você agora?']] },
        { id: 5, nivel: 'hoje', n: 'Carla', x: 'Conversa parada há 2 dias em Qualificação', prazo: 'hoje',
          m: 'Carla, lembrei de você hoje 🌷\nVocê me contou que queria algo natural. Quer ver como a Dra. Kamila trabalha isso?' },
        { id: 6, nivel: 'hoje', n: 'Bianca', x: 'Faltou na primeira consulta de terça e não remarcou', prazo: 'hoje',
          m: 'Bianca, sentimos sua falta na terça 🌷\nEstá tudo bem com você? Posso guardar um novo horário com a Dra. Kamila.',
          w: 'Sem cobrança e sem cobrar explicação.' },
        { id: 7, nivel: 'semana', n: 'Aline', x: 'Veio por indicação e está sem conversa há 10 dias', prazo: 'esta semana',
          m: 'Aline, a Sônia falou tão bem de você 🌷\nQuer que eu te conte como é a primeira consulta com a Dra. Kamila?' },
      ],
    },
    {
      id: 'deise', nome: 'Deise', papel: 'equipe',
      sub: 'Uma paciente precisa de você agora. O resto cabe no dia.',
      tarefas: [
        { id: 11, nivel: 'agora', n: 'Sandra', x: 'Contou que está com inchaço, 2 dias depois do procedimento', prazo: 'até 10h30',
          tags: [['Pós', 'red'], ['Com a Angélica', 'brn']],
          s: '“Acordei com o lábio bem inchado, é normal?”',
          m: 'Sandra, obrigada por me contar 🌷\nImagino o incômodo. Já falei com a Dra. Angélica e ela te liga ainda hoje, até as 16h. Se piorar antes disso, me chame aqui que eu resolvo na hora.',
          nt: 'Avise a Dra. Angélica antes de mandar. Quem recebeu a queixa acompanha até resolver.' },
        { id: 12, nivel: 'agora', n: 'Rita', x: 'Procedimento sexta às 14h, contrato sem assinatura no WEsthetics', prazo: 'até 17h',
          m: 'Rita, falta só um passo para sexta 🌷\nTe mandei o contrato para assinar pelo celular. Leva um minuto. Qualquer dúvida, estou aqui.' },
        { id: 13, nivel: 'agora', n: 'Helena', x: 'Consulta amanhã às 9h, sem confirmação', prazo: 'até 15h',
          m: 'Helena, amanhã a Dra. Kamila te espera às 9h 🌷\nMe confirma aqui com um “sim”?' },
        { id: 14, nivel: 'hoje', n: 'Cláudia', x: 'Orçamento aprovado há 9 dias, procedimento ainda não marcado', prazo: 'hoje',
          m: 'Cláudia, separei dois horários para o seu procedimento 🌷\nTerça às 9h ou quarta às 16h. Algum deles fica bom?' },
        { id: 15, nivel: 'hoje', n: 'Vera', x: 'Acompanhamento de 20 dias vence hoje', prazo: 'hoje',
          m: 'Vera, já faz 20 dias 🌷\nComo você está se sentindo com o resultado? Me conta.' },
        { id: 16, nivel: 'hoje', n: 'Lúcia', x: 'Consulta sexta e ainda sem anamnese', prazo: 'hoje',
          m: 'Lúcia, para a Dra. Kamila te conhecer melhor antes de sexta 🌷\nPode preencher esta ficha rápida? Leva cinco minutos.' },
        { id: 17, nivel: 'semana', n: 'Teresa', x: '74 dias sem vir e nada marcado', prazo: 'esta semana',
          tags: [['Reativar', 'grn']],
          m: 'Teresa, a Dra. Kamila lembrou de você 🌷\nJá está na época de rever o seu resultado. Quer que eu guarde um horário?' },
        { id: 18, nivel: 'semana', n: 'Márcia', x: 'Primeira consulta ontem: pedir avaliação no Google', prazo: 'esta semana',
          m: 'Márcia, foi um prazer te receber 🌷\nSe puder contar como foi, ajuda muito outras mulheres a nos encontrar: [link do Google]',
          w: 'Só para paciente nova. Nunca nos primeiros cuidados.' },
        { id: 19, nivel: 'semana', n: 'Sílvia', x: 'Aniversário no sábado', prazo: 'sábado',
          m: 'Sílvia, feliz aniversário! 🌷\nQue o seu ano seja leve e bonito. Um beijo de toda a equipe KF.' },
      ],
    },
    { id: 'carlos', nome: 'Carlos', papel: 'dono', tarefas: [] },
  ],

  // Feitas e adiadas que já aconteceram antes de abrir (para a linha do tempo do Carlos).
  inicio: [
    { id: 13, estado: 'feita', h: '08:52' },
    { id: 15, estado: 'feita', h: '09:05' },
    { id: 5, estado: 'adiada', h: '09:31', motivo: 'Ela pediu para falar depois das 18h' },
  ],

  // Faccia (exemplo). Na versão real vem da API, só leitura, a cada 1 ou 2 minutos.
  clinica: [
    { h: '08:30', tipo: 'Primeira consulta', n: 'Joana', st: 'Finalizado', pg: 'Pago' },
    { h: '09:30', tipo: 'Procedimento', n: 'Beatriz', st: 'Em atendimento', pg: 'A receber' },
    { h: '10:30', tipo: 'Revisão', n: 'Cecília', st: 'Chegou', pg: '' },
    { h: '11:30', tipo: 'Primeira consulta', n: 'Larissa', st: 'Confirmado', pg: 'Pago' },
    { h: '14:00', tipo: 'Recorrência', n: 'Mônica', st: 'Agendado', pg: 'A receber' },
    { h: '16:00', tipo: 'Procedimento', n: 'Rosana', st: 'Confirmado', pg: 'A receber' },
  ],

  // Respostas prontas. Os textos finais virão dos scripts oficiais aprovados pelo Carlos.
  respostas: [
    { tema: 'Valor', itens: [
      ['Quanto custa?', 'O valor depende do que a Dra. Kamila indicar para o seu rosto, por isso tudo começa na consulta. Quer que eu veja os horários desta semana?'],
      ['Achei caro.', 'Entendo 🌷 O que você mais quer garantir no resultado? Assim te explico o que está incluído.'],
    ] },
    { tema: 'Resultado', itens: [
      ['Vai ficar artificial?', 'Esse cuidado é o que a Dra. Kamila mais leva a sério. Ela trabalha para realçar o que já é seu. Quer ver como ela avalia isso na consulta?'],
    ] },
    { tema: 'Medo', itens: [
      ['Tenho medo de dor.', 'É muito comum sentir isso 🌷 O que mais te preocupa? Te conto como a Dra. Kamila cuida desse momento.'],
    ] },
    { tema: 'Agenda', itens: [
      ['Não tenho tempo agora.', 'Sem problema. Qual semana fica mais tranquila para você? Eu guardo o horário.'],
    ] },
    { tema: 'Decisão', itens: [
      ['Vou pensar.', 'Claro, a decisão é sua 🌷 O que pesa mais para você agora?'],
      ['Preciso falar com meu marido.', 'Faz todo sentido. Quer que eu mande um resumo para vocês olharem juntos?'],
    ] },
    { tema: 'Reclamação', itens: [
      ['Paciente insatisfeita', 'Obrigada por me contar 🌷 Sinto muito por isso. Vou resolver com você: [o que vai ser feito] até [hora de hoje]. Qualquer coisa antes, me chame aqui.'],
    ] },
  ],
};
