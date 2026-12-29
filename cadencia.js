// Como conduzir o lead (Carlos, 14/12: "Pode fazer"; texto revisto em 29/12 pelas regras de 28/12).
// Quadro fixo na aba da Renata e da Isis. Sem número, sem valor de tratamento e sem negociação na tela:
// por mensagem só se agenda e se cria a consciência de que a consulta presencial é necessária.
// Valor de tratamento, desconto e parcela ficam só com a Dra. Kamila e a Deise.
window.CADENCIA = {
  regras: [
    { curta: 'Entenda antes de falar de dinheiro', x: 'Primeiro pergunte o que a pessoa já fez e o que gostaria de ver diferente, uma pergunta por vez. Nesse momento, nenhum valor.' },
    { curta: 'Responda logo', x: 'Quanto antes a pessoa recebe a resposta, mais a conversa segue. Responda ao que a pessoa disse antes de qualquer outra coisa.' },
    { curta: 'Mostre o que a consulta entrega', x: 'Antes de qualquer valor, explique a consulta presencial com a Dra. Kamila: avaliação completa e um plano feito para a pessoa, levando em conta desejo, tempo, limites de saúde e condições.' },
    { curta: 'Diga o valor da consulta', x: 'Quando a pessoa perguntar, ou depois de explicar o que a consulta entrega, diga o valor da consulta: R$ 300. Valor de tratamento, desconto e parcela não se falam por mensagem.' },
    { curta: 'Ofereça dia e hora', x: 'Quem mostrou interesse recebe dois horários concretos, com dia e hora. Toda mensagem termina com uma pergunta, para a conversa não parar no "ok".' },
  ],
  perguntas: [
    'Qual desses dois horários fica mais confortável para você: [dia A] ou [dia B]?',
    'Podemos confirmar?',
    'Posso verificar a disponibilidade para agendamento?',
    'O que você gostaria de ver diferente quando se olha hoje?',
    'Tem alguma data ou evento em mente?',
  ],
  esfria: [
    'A pessoa responde curto e ninguém faz a próxima pergunta.',
    'A pessoa escreve por último e fica sem resposta nossa.',
    'A pessoa recebe o valor sem nenhum horário e a conversa para.',
    'A pessoa diz "vou pensar" ou "depois" e não sai uma data.',
    'Perguntas de roteiro em bloco, como pedir foto do rosto. Uma pergunta por vez, depois de responder ao que foi dito.',
  ],
  tratamento: 'Valor de tratamento não se discute por mensagem, qualquer que seja o tratamento. Quem pergunta preço recebe a explicação da consulta e o valor dela; o tratamento fica para a Dra. Kamila e a Deise, na consulta.',
};
