// Caminho até a consulta (Carlos, 23/12): o que a pessoa disse, a resposta e o que pode vir depois, até a consulta marcada.
// Textos aprovados pelo Carlos em 23/12. Lógica pura, sem rede, sem tela e sem dado de paciente; a tela fica em arvore.js.
// Cada passo: f fala; r o que a equipe fez (degrau); m mensagem; m2 quando a consulta já foi explicada nesta conversa;
// m3 quando o passo se repete; p por quê; n não dizer; a depois de enviar; al aviso; g orientação sem mensagem; t pergunta; o reações.
// Terceiro item da reação: 'fim' = encerra com elegância.
(function (raiz) {
  'use strict';
  const CAMPOS = {
    nome:    { r: 'nome', l: 'Primeiro nome', d: 'Como a pessoa gosta de ser chamada', ex: 'Alex' },
    queixa:  { r: 'o que incomoda', l: 'O que incomoda', d: 'Com as palavras que a pessoa usou', ex: 'a flacidez no pescoço' },
    entender:{ r: 'o que quer entender', l: 'O que quer entender na consulta', d: 'Com as palavras que a pessoa usou', ex: 'quanto tempo leva o tratamento' },
    duvida:  { r: 'a pergunta', l: 'A pergunta para a Dra.', d: 'Do jeito que a pessoa escreveu', ex: 'se o inchaço dura muitos dias' },
    proc:    { r: 'o procedimento', l: 'O procedimento', d: 'O que a pessoa pediu', ex: 'o preenchimento labial' },
    pesa:    { r: 'o que pesa', l: 'O que pesa na escolha', d: 'Com as palavras que a pessoa usou', ex: 'a segurança' },
    quando:  { r: 'quando', l: 'Quando retomar', d: 'Continue a frase: eu te chamo…', ex: 'na segunda-feira, dia 11' },
    diaA:    { r: 'horário 1', l: 'Primeiro horário', d: 'Livre de verdade no Faccia', ex: 'terça às 15h' },
    diaB:    { r: 'horário 2', l: 'Segundo horário', d: 'Livre de verdade no Faccia', ex: 'quinta às 10h' },
    diaC:    { r: 'novo horário 1', l: 'Novo horário 1', d: 'Dentro do período que a pessoa disse', ex: 'sexta às 17h' },
    diaD:    { r: 'novo horário 2', l: 'Novo horário 2', d: 'Dentro do período que a pessoa disse', ex: 'sábado às 9h' },
    dia:     { r: 'horário escolhido', l: 'Horário escolhido', d: 'O que a pessoa escolheu', ex: 'terça, dia 5, às 15h' }
  };

  const INICIO = [
    ['Perguntou', [
      ['Quanto custa a consulta?', 'valor', 'Ainda não contou o que incomoda'],
      ['Quanto custa a consulta?', 'valorq', 'Já contou o que incomoda'],
      ['A avaliação não é gratuita?', 'gratis'],
      ['Esse valor abate do tratamento?', 'abate'],
      ['E se eu não fizer o tratamento?', 'senao'],
      ['Por que pagar antes?', 'antecipado']
    ]],
    ['Hesitou', [
      ['Achei caro', 'caro'],
      ['Em outro lugar não cobram', 'outra'],
      ['Vou pensar', 'pensar'],
      ['Preciso falar com alguém antes', 'falar'],
      ['Agora não dá', 'momento']
    ]],
    ['Depois de pagar', [
      ['Quero meu dinheiro de volta', 'devolve']
    ]],
    ['Silenciou ou decidiu', [
      ['Parou de responder', 'silencio'],
      ['Quero marcar', 'marcar'],
      ['Não quero seguir', 'recusa']
    ]]
  ];

  const NOS = {
    valor: { f: 'Quanto custa a consulta?',
      r: 'Você passou o valor e o que está nele',
      m: '{nome}, a consulta com a Dra. Kamila é R$ 300. São 1h30 só para você: ela estuda o seu rosto de perto, ouve o que você deseja e planeja o que faz sentido para o seu caso. O que te fez procurar a Dra. agora?',
      p: 'Quem pergunta o preço recebe o preço, na mesma mensagem e sem rodeio. A pergunta final traz o motivo da procura, que é o que dá sentido ao valor.',
      n: ['“Não passamos valor por mensagem”', '“São só R$ 300”'],
      o: [['Contou o que incomoda', 'contou'], ['Achei caro', 'caro'], ['A avaliação não é gratuita?', 'gratis'], ['Esse valor abate do tratamento?', 'abate'], ['Parou de responder', 'silencio']] },

    valorq: { f: 'Quanto custa a consulta?',
      r: 'Você ligou o valor ao que incomoda',
      m: '{nome}, você me contou sobre {queixa}, e é por aí que a Dra. Kamila começa: são 1h30 só para você, para ela olhar isso de perto, ouvir o que você deseja e planejar o seu caso. O valor da consulta é R$ 300. O que você mais quer entender nesse dia?',
      p: 'O valor chega ligado ao que a pessoa já contou. Nas conversas lidas em que o valor apareceu e a consulta foi marcada, a equipe tinha falado da queixa antes.',
      n: ['O valor sozinho, sem retomar o que a pessoa contou', 'Um procedimento, antes de a Dra. avaliar'],
      o: [['Disse o que quer entender', 'entender'], ['Achei caro', 'caro'], ['Esse valor abate do tratamento?', 'abate'], ['Quero marcar', 'marcar'], ['Parou de responder', 'silencio']] },

    contou: { f: 'Contou o que incomoda',
      r: 'Você retomou a queixa e ofereceu horários',
      m: 'Obrigada por me contar, {nome}. A Dra. Kamila vai olhar com calma {queixa} e ouvir o que você espera, antes de sugerir qualquer caminho. Tenho {diaA} e {diaB}. Qual combina mais com a sua rotina?',
      p: 'A pessoa abriu uma porta. A resposta entra por ela: repete a queixa, mostra o que a consulta faz com isso e oferece o horário.',
      n: ['“Entendi” e já mandar os horários', '“Isso é fácil de resolver”'],
      o: [['Escolheu um horário', 'fecha'], ['Nenhum dos dois serve', 'outros'], ['Achei caro', 'caro'], ['Tem uma dúvida clínica', 'clinica'], ['Vou pensar', 'pensar']] },

    entender: { f: 'Disse o que quer entender',
      r: 'Você anotou para a Dra. e ofereceu horários',
      m3: '{nome}, anotei isso também: {entender}. A Dra. já vai te receber sabendo o que importa para você. Tenho {diaA} e {diaB}. Qual fica melhor?',
      m: '{nome}, já deixei anotado para a Dra.: {entender}. Assim ela sabe, antes de te receber, o que é importante para você. Tenho {diaA} e {diaB}. Qual fica melhor?',
      p: 'O que a pessoa disse vira parte da consulta. Ela percebe que já começou a ser cuidada, e o horário é a continuação natural.',
      n: ['Responder a parte clínica no lugar da Dra.', 'Dizer que anotou sem anotar no Kommo'],
      o: [['Escolheu um horário', 'fecha'], ['Nenhum dos dois serve', 'outros'], ['O valor ainda pesa', 'alto'], ['Vou pensar', 'pensar']] },

    caro: { f: 'Achei caro',
      r: 'Você mostrou o que está nesse valor',
      m2: '{nome}, entendo. Esse valor cobre a consulta inteira: o exame, a conversa e o planejamento. Mesmo que você decida não tratar agora, sai entendendo o seu rosto e as suas opções. O que você gostaria de ter claro ao sair de lá?',
      m: '{nome}, entendo, e quero te mostrar o que está nesse valor: 1h30 da Dra. Kamila só para você, o estudo do seu rosto e o planejamento do seu caso. Mesmo que você decida não tratar agora, sai sabendo o que faz sentido para você. O que você gostaria de ter claro ao sair de lá?',
      p: 'Reconhece em uma palavra e afirma o que a pessoa recebe, sem pedir desculpa pelo valor. Já responde à dúvida que costuma vir depois: “e se eu não fizer nada?”.',
      n: ['Desconto na consulta', '“É barato perto do tratamento”', '“O que pesa mais, o valor ou a dúvida se vale?”'],
      o: [['Disse o que quer ter claro', 'entender'], ['Continuo achando alto', 'alto'], ['Agora não dá', 'momento'], ['Esse valor abate do tratamento?', 'abate'], ['Parou de responder', 'silencio']] },

    alto: { f: 'Continuo achando alto',
      r: 'Você mostrou que a consulta evita gasto errado',
      m: '{nome}, respeito o seu cuidado com o que investe, e é justamente para isso que a consulta serve. Antes de gastar com qualquer procedimento, você descobre com a Dra. o que vale a pena para o seu rosto e o que dá para deixar de lado. O que faria essa consulta valer a pena para você?',
      p: 'Segunda resposta, firme e gentil. O cuidado com o dinheiro, que era o motivo para não vir, vira o motivo para vir.',
      n: ['Repetir a mesma explicação', 'Encerrar aqui: ainda não houve um não'],
      o: [['Disse o que faria valer', 'entender'], ['Agora não dá', 'momento'], ['Quero marcar', 'marcar'], ['Não quero seguir', 'recusa', 'fim']] },

    alto2: { f: 'O valor continua pesando',
      r: 'Você deixou o convite aberto, sem insistir',
      m: '{nome}, obrigada pela franqueza. O convite continua de pé, e não quero que ele vire um peso para você. Prefere que eu te procure mais para a frente ou que eu espere você me chamar?',
      p: 'O valor já foi explicado de dois jeitos. Uma terceira explicação vira insistência; oferecer duas saídas gentis mantém a porta aberta.',
      n: ['Explicar o valor pela terceira vez', 'Baixar o preço para não perder'],
      o: [['Prefere que você procure', 'semdata'], ['Prefere chamar quando quiser', 'livre', 'fim'], ['Quero marcar', 'marcar']] },

    gratis: { f: 'A avaliação não é gratuita?',
      r: 'Você mostrou que é uma consulta completa',
      m2: '{nome}, faz sentido perguntar, porque há lugares que trabalham assim. Aqui é uma consulta completa com a própria Dra. Kamila, do exame ao planejamento, com tempo para ouvir você. O que você gostaria que ela olhasse primeiro?',
      m: '{nome}, faz sentido perguntar, porque há lugares que trabalham assim. Aqui é uma consulta completa com a própria Dra. Kamila: 1h30 só para você, por R$ 300, com o estudo do seu rosto e o planejamento do seu caso. O que você gostaria que ela olhasse primeiro?',
      p: 'A pessoa compara com uma avaliação rápida. A resposta mostra que é outra coisa e volta para o que ela quer mudar.',
      n: ['Justificar o preço com custos da clínica', 'Criticar quem avalia de graça'],
      o: [['Contou o que incomoda', 'contou'], ['Em outro lugar não cobram', 'outra'], ['Esse valor abate do tratamento?', 'abate'], ['Continuo achando alto', 'alto'], ['Parou de responder', 'silencio']] },

    abate: { f: 'Esse valor abate do tratamento?',
      r: 'Você explicou quando o valor entra no tratamento',
      m: '{nome}, o valor da consulta entra no tratamento completo que a Dra. montar para você. Se a escolha for um procedimento avulso, a consulta fica à parte. O que você gostaria de mudar primeiro?',
      p: 'A regra inteira de uma vez, com as duas situações. Quem ouve só metade volta a perguntar, ou se sente enganado depois.',
      n: ['“A consulta é separada do tratamento”', '“Vira crédito”', '“Abate de qualquer procedimento”'],
      o: [['Contou o que incomoda', 'contou'], ['Quero só um procedimento', 'avulso'], ['E se eu não fizer o tratamento?', 'senao'], ['Quero marcar', 'marcar']] },

    avulso: { f: 'Quero só um procedimento',
      r: 'Você levou o pedido para a Dra. confirmar',
      m: '{nome}, pode ser que {proc} seja mesmo o que você precisa, e é na consulta que a Dra. confirma isso, olhando o seu rosto de perto. Assim você não investe em algo de que não precisa. Tenho {diaA} e {diaB}. Qual fica melhor?',
      p: 'Não contraria o pedido nem empurra um tratamento maior. A consulta entra como a segurança de escolher certo.',
      n: ['“Você vai precisar de mais do que isso”', 'Confirmar o procedimento sem a Dra.'],
      o: [['Escolheu um horário', 'fecha'], ['Nenhum dos dois serve', 'outros'], ['Continuo achando alto', 'alto'], ['Vou pensar', 'pensar']] },

    senao: { f: 'E se eu não fizer o tratamento?',
      r: 'Você mostrou que a consulta vale por si',
      m: '{nome}, a decisão de tratar é sempre sua, e a consulta vale por si: você faz as suas perguntas, ouve a Dra. sobre o seu rosto e decide depois, sem pressa. Que pergunta você levaria para ela?',
      p: 'Tira o medo de se comprometer. A pessoa entende que está reservando uma conversa com a Dra., e não comprando um tratamento.',
      n: ['“Todo mundo acaba fazendo”', 'Prometer ou negar devolução: se pedirem, vá em “Quero meu dinheiro de volta”'],
      o: [['Disse a pergunta', 'entender'], ['É uma dúvida clínica', 'clinica'], ['Continuo achando alto', 'alto'], ['Quero marcar', 'marcar']] },

    outra: { f: 'Em outro lugar não cobram',
      r: 'Você deu um critério para comparar',
      m2: '{nome}, vale a pena comparar, sim. Só olhe duas coisas: quem vai te avaliar e quanto tempo essa pessoa terá para você. Aqui a Dra. Kamila cuida disso pessoalmente e sem pressa. O que mais pesa para você nessa escolha?',
      m: '{nome}, vale a pena comparar, sim. Só olhe duas coisas: quem vai te avaliar e quanto tempo essa pessoa terá para você. Aqui é a própria Dra. Kamila, por 1h30, com o planejamento feito para o seu caso. O que mais pesa para você nessa escolha?',
      p: 'Dá à pessoa um critério para comparar, em vez de disputar preço. E não fala mal de ninguém.',
      n: ['Falar mal de outra clínica', '“O barato sai caro”'],
      o: [['Disse o que pesa', 'pesa'], ['É o valor mesmo', 'alto'], ['Quero marcar', 'marcar'], ['Vou pensar', 'pensar']] },

    pesa: { f: 'Disse o que pesa',
      r: 'Você usou o critério da pessoa para convidar',
      m: '{nome}, se o que mais pesa é {pesa}, a consulta é o melhor lugar para você tirar a sua conclusão: dá para perguntar tudo à Dra. e ver como ela trabalha, antes de decidir qualquer tratamento. Tenho {diaA} e {diaB}. Qual fica melhor para você?',
      p: 'Usa o critério da própria pessoa como argumento para vir. Ela não precisa acreditar em nós: pode conferir.',
      n: ['“Pode confiar, somos os melhores”', 'Mandar foto ou relato de outra pessoa sem autorização'],
      o: [['Escolheu um horário', 'fecha'], ['Nenhum dos dois serve', 'outros'], ['Vou pensar', 'pensar']] },

    antecipado: { f: 'Por que pagar antes?',
      r: 'Você explicou a reserva e ofereceu horários',
      m2: '{nome}, porque é o pagamento que reserva o horário só para você na agenda da Dra. Kamila. Assim que ele entrar, eu te mando o dia e a hora por escrito. Tenho {diaA} e {diaB}. Qual você prefere?',
      m: '{nome}, porque é o pagamento que separa 1h30 da agenda da Dra. Kamila só para você. Assim que ele entrar, eu te mando o dia e a hora por escrito. Tenho {diaA} e {diaB}. Qual você prefere?',
      p: 'O motivo é verdadeiro e cabe em uma frase. Logo depois vem o que a pessoa recebe em troca: a reserva por escrito.',
      n: ['“É regra da clínica”', '“É porque muita gente falta”'],
      o: [['Escolheu um horário', 'fecha'], ['Tenho receio de pagar por Pix', 'receio'], ['Nenhum dos dois serve', 'outros'], ['Continuo achando alto', 'alto']] },

    receio: { f: 'Tenho receio de pagar por Pix',
      r: 'Você acolheu o cuidado e deu o endereço',
      m: '{nome}, você faz bem em ter esse cuidado. Antes de pagar, confira com calma os dados que aparecem no Pix e pergunte o que quiser. A Clínica KF fica no Edifício Horto Office, na Rua Waldemar Falcão, em Salvador. O que mais te deixaria à vontade para reservar?',
      p: 'O receio é justo. Dar um endereço e tempo para conferir transmite mais confiança do que insistir.',
      n: ['“Pode confiar”', 'Pressa para mandar o comprovante'],
      o: [['Ficou à vontade', 'marcar'], ['Prefere esperar', 'semdata']] },

    pensar: { f: 'Vou pensar',
      r: 'Você resumiu tudo e perguntou o que falta',
      m2: 'Claro, {nome}. A decisão de tratar é sempre sua, e a consulta serve para você decidir com clareza. O que ainda falta saber para você resolver?',
      m: 'Claro, {nome}. Para você pensar com tudo em mãos: são 1h30 só suas com a Dra. Kamila, por R$ 300, e você sai entendendo o seu caso, com a decisão de tratar sempre nas suas mãos. O que ainda falta saber para você decidir?',
      p: '“Vou pensar” costuma guardar uma pergunta que não foi feita. A resposta resume tudo em uma frase e convida essa pergunta a aparecer.',
      n: ['“Pensar em quê?”', '“As vagas estão acabando”, se não for verdade'],
      o: [['É o valor', 'alto'], ['É medo ou dúvida clínica', 'clinica'], ['É o horário', 'outros'], ['Só preciso de tempo', 'semdata'], ['Parou de responder', 'silencio'], ['Não quero seguir', 'recusa', 'fim']] },

    falar: { f: 'Preciso falar com alguém antes',
      r: 'Você entregou a explicação pronta',
      m2: '{nome}, conversar antes de decidir é um bom cuidado. Para facilitar, você pode contar assim: é uma consulta com a Dra. Kamila para entender o seu caso, antes de escolher qualquer tratamento. O que essa pessoa vai querer saber primeiro?',
      m: '{nome}, conversar antes de decidir é um bom cuidado. Para facilitar, você pode contar assim: é uma consulta de 1h30 com a Dra. Kamila, por R$ 300, para entender o seu caso antes de escolher qualquer tratamento. O que essa pessoa vai querer saber primeiro?',
      p: 'A conversa vai acontecer sem você por perto. A resposta entrega a explicação pronta, para a pessoa não chegar lá só com o preço.',
      n: ['“Mas a decisão é sua”', 'Perguntar quem é a pessoa'],
      o: [['Vai querer saber do valor', 'terceiro'], ['Vai querer saber se é seguro', 'clinica'], ['Disse quando vão conversar', 'retorno'], ['Parou de responder', 'silencio']] },

    terceiro: { f: 'Vai querer saber do valor',
      r: 'Você deu o que o preço não mostra',
      m: '{nome}, então leve a parte que o preço não mostra: quem te recebe é a própria Dra. Kamila, e você volta para casa entendendo o seu caso, mesmo que não trate nada. Quando vocês costumam conversar com calma?',
      p: 'Dá o argumento que a pessoa vai precisar usar. A pergunta final já combina o momento do retorno, sem cobrar.',
      n: ['Pedir para falar direto com a outra pessoa', 'Deixar sem data'],
      o: [['Disse quando vão conversar', 'retorno'], ['A outra pessoa achou caro', 'opiniao'], ['Quero marcar', 'marcar']] },

    opiniao: { f: 'A outra pessoa achou caro',
      r: 'Você devolveu a decisão a quem procurou',
      m: '{nome}, que bom que vocês conversaram. Quem olha de fora vê o preço. Quem vive isso todo dia é você, e a consulta existe para te dar clareza sobre o seu próprio caso. E para você, o que ficou dessa conversa?',
      p: 'Não disputa com a outra pessoa. Devolve a decisão a quem procurou a clínica, com respeito aos dois.',
      n: ['Criticar a opinião da outra pessoa', '“Você não precisa de permissão”'],
      o: [['Ainda quer vir', 'marcar'], ['Também achou alto', 'alto'], ['Agora não dá', 'momento'], ['Não quero seguir', 'recusa', 'fim']] },

    momento: { f: 'Agora não dá',
      r: 'Você aceitou o tempo e perguntou a semana',
      m: '{nome}, tudo bem, o momento certo é o seu. Para eu já te procurar com horários em mãos, qual semana costuma ficar mais tranquila para você?',
      p: 'Aceita o adiamento e combina a data. Nas conversas de novembro, quem adiou com data marcada agendou; quem adiou sem data quase sempre se perdeu.',
      n: ['“Então me avisa quando puder”', '“O valor vai subir”, se não for verdade'],
      o: [['Disse uma semana', 'retorno'], ['Não sabe quando', 'semdata'], ['Na verdade, é o valor', 'alto'], ['Não quero seguir', 'recusa', 'fim']] },

    semdata: { f: 'Não sabe quando',
      r: 'Você propôs uma data para retomar',
      m: '{nome}, sem pressa. Para você não precisar se lembrar disso, eu te chamo {quando}, só para saber como você está com essa ideia. Se outro momento for melhor, qual seria?',
      p: 'Quem propõe a data é você, e a pessoa só ajusta. Pede menos esforço do que escolher uma data do zero.',
      n: ['Deixar a conversa aberta, sem data', 'Chamar antes do combinado'],
      o: [['Concordou ou deu outra data', 'retorno'], ['Prefere não combinar', 'livre', 'fim']] },

    retorno: { f: 'Disse quando',
      r: 'Você confirmou o dia do retorno',
      m: 'Combinado, {nome}. Eu te chamo {quando}. Se aparecer alguma pergunta antes disso, me escreve por aqui, que eu te respondo.',
      p: 'Confirma por escrito e não faz pergunta nova: o combinado já foi feito.',
      n: ['Mandar mensagem antes da data', 'Esquecer a data: ela é a promessa'],
      a: 'Crie a tarefa no Kommo com a data combinada e o motivo do adiamento. Se passar de 24 horas, o retorno sai por modelo aprovado pela Meta.',
      o: [['Chegou a data combinada', 'modelo'], ['Quero marcar', 'marcar']] },

    clinica: { f: 'Tem uma dúvida clínica',
      r: 'Você anotou a dúvida para a Dra.',
      m3: '{nome}, vou levar essa pergunta à Dra. Kamila junto com o que você já me contou: {duvida}. Ela te explica olhando o seu rosto. Tenho {diaA} e {diaB}. Qual fica melhor?',
      m: '{nome}, essa pergunta merece a resposta de quem vai olhar o seu rosto. Já deixei anotado para a Dra. Kamila: {duvida}. Na consulta ela te explica com calma, antes de você decidir qualquer coisa. Tenho {diaA} e {diaB}. Qual fica melhor?',
      p: 'A dúvida vira motivo para a consulta, sem resposta clínica improvisada.',
      n: ['“É tranquilo”, “não dói”, “é rápido”', 'Prazo de recuperação ou de duração'],
      al: 'Sintoma, gravidez, amamentação, alergia ou remédio não é objeção. Leve à Dra. Kamila no mesmo dia, antes de falar em horário.',
      o: [['Escolheu um horário', 'fecha'], ['Nenhum dos dois serve', 'outros'], ['Quer a resposta antes de marcar', 'antes'], ['Vou pensar', 'pensar']] },

    antes: { f: 'Quer a resposta antes de marcar',
      r: 'Você ficou de trazer a resposta da Dra.',
      m: '{nome}, entendo que essa resposta seja importante para você. Vou levar a sua pergunta à Dra. Kamila e volto aqui com o que ela puder adiantar. O que depende de examinar o seu rosto, ela te explica na consulta. Tem mais alguma coisa que você queira que eu pergunte a ela?',
      p: 'Não força o horário em cima de um medo. Você assume um compromisso e volta com a resposta de quem pode dar.',
      n: ['Responder por conta própria', 'Prometer a volta e não voltar'],
      a: 'Leve a pergunta à Dra. Kamila hoje e registre no Kommo. Quando ela responder, mande a resposta com as palavras dela e só depois ofereça os horários.',
      o: [['Recebeu a resposta e quer vir', 'marcar'], ['Parou de responder', 'silencio']] },

    marcar: { f: 'Quero marcar',
      r: 'Você ofereceu dois horários',
      m3: '{nome}, que bom. Tenho {diaA} e {diaB} com a Dra. Kamila. Qual fica melhor para você?',
      m: '{nome}, vai ser um prazer receber você. Tenho {diaA} e {diaB} com a Dra. Kamila. Qual combina melhor com a sua rotina?',
      p: 'Quem decidiu quer facilidade. Dois horários reais e nenhuma explicação a mais.',
      n: ['Voltar a explicar a consulta', 'Horário que não está livre no Faccia'],
      o: [['Escolheu um horário', 'fecha'], ['Nenhum dos dois serve', 'outros'], ['Por que pagar antes?', 'antecipado'], ['Parou de responder', 'silencio']] },

    outros: { f: 'Nenhum dos dois serve',
      r: 'Você perguntou pela rotina',
      m: 'Sem problema, {nome}, a gente encontra um horário que caiba na sua rotina. Que dia da semana e que período costumam ser mais tranquilos para você?',
      p: 'O horário não serviu, mas a vontade continua. Pergunte pela rotina antes de oferecer outro par de horários.',
      n: ['“Você não conseguiria de manhã?”', '“Só tenho esses”, se não for verdade'],
      o: [['Disse o melhor período', 'novos'], ['Só mais para a frente', 'momento'], ['Parou de responder', 'silencio']] },

    novos: { f: 'Disse o melhor período',
      r: 'Você trouxe dois novos horários',
      m: '{nome}, com o que você me contou da sua rotina, encontrei {diaC} e {diaD}. Qual dos dois você prefere?',
      p: 'Mostra que você ouviu e procurou. Agora a escolha é fácil.',
      n: ['Oferecer fora do período que a pessoa disse'],
      o: [['Escolheu um horário', 'fecha'], ['Ainda não serve', 'procura']] },

    procura: { f: 'Ainda não serve',
      r: 'Você continuou procurando um horário',
      m: '{nome}, então eu continuo procurando por você. Assim que abrir um horário no período que me disse, te aviso por aqui. Com quanta antecedência você precisa saber para conseguir vir?',
      p: 'A busca passa a ser sua, e a pessoa só espera. A resposta dela diz se dá para aproveitar uma desistência.',
      n: ['Encerrar por falta de horário'],
      a: 'Crie a tarefa no Kommo com o dia e o período que servem e a antecedência necessária.',
      o: [['Surgiu um horário', 'novos'], ['Melhor em outro mês', 'momento']] },

    fecha: { f: 'Escolheu um horário',
      r: 'Você confirmou o horário e avisou do Pix',
      m3: '{nome}, então seguimos com {dia}. Te mando a chave do Pix na próxima mensagem e, assim que o pagamento entrar, eu te confirmo tudo por escrito.',
      m: 'Perfeito, {nome}: {dia}, com a Dra. Kamila. Para confirmar a reserva, são R$ 300 por Pix, e a chave vai na próxima mensagem. Assim que o pagamento entrar, eu te confirmo tudo por escrito.',
      p: 'Repete o combinado e diz o próximo passo. A chave vai em mensagem separada, para a pessoa copiar com um toque.',
      n: ['Mandar a chave antes de a pessoa escolher o horário', '“Está garantido”, antes do pagamento'],
      o: [['Pagou', 'confirmado'], ['Ainda não pagou', 'lembrete'], ['Tenho receio de pagar por Pix', 'receio'], ['Parou de responder', 'silencio']] },

    lembrete: { f: 'Ainda não pagou',
      r: 'Você lembrou da reserva com gentileza',
      m: '{nome}, {dia} ainda está livre na agenda da Dra. Kamila, e a reserva se confirma com o pagamento. O que falta para a gente deixar tudo certo?',
      p: 'Um lembrete gentil no mesmo dia. A pergunta descobre se é esquecimento, dúvida ou valor.',
      n: ['Que o horário está livre, sem conferir no Faccia', '“Vou ter que liberar a vaga”, se não for verdade', 'Vários lembretes seguidos'],
      o: [['Pagou', 'confirmado'], ['É o valor', 'alto'], ['Tenho receio de pagar por Pix', 'receio'], ['Quer outro dia', 'outros'], ['Parou de responder', 'silencio']] },

    confirmado: { f: 'Pagou',
      r: 'Você confirmou a consulta',
      m: '{nome}, recebido, e a sua consulta está confirmada: {dia}. Estamos no Edifício Horto Office, na Rua Waldemar Falcão, em Salvador. O que você gostaria que a Dra. Kamila já soubesse antes de te receber?',
      p: 'A última pergunta não é formalidade: a resposta vai para a Dra., e a pessoa sente que a consulta já começou.',
      n: ['Só “ok, recebido”'],
      a: 'Marque no Faccia e no Kommo. Passe à Dra. Kamila o que incomoda, o que a pessoa quer entender e o que ela respondeu agora.',
      o: [['Quero meu dinheiro de volta', 'devolve']] },

    devolve: { f: 'Quero meu dinheiro de volta',
      r: 'Você acolheu e perguntou o que aconteceu',
      m: '{nome}, obrigada por me avisar. Quero entender direitinho para cuidar disso da melhor forma. O que aconteceu? Vou ver o seu caso com a equipe e te respondo ainda hoje.',
      p: 'A pessoa quer ser ouvida antes de ouvir uma regra. Você acolhe, entende o motivo e assume o retorno, sem prometer nem negar.',
      n: ['“Não devolvemos”', '“Pode deixar que devolvemos”, antes de ver o caso', 'Qualquer cobrança pela falta ou pelo aviso em cima da hora'],
      a: 'Veja no Faccia e no Kommo se a pessoa avisou e com que antecedência.',
      o: [['Explicou o que aconteceu', 'analise'], ['Prefere remarcar', 'analise']] },

    analise: { f: 'O caso da devolução',
      r: 'Você levou o caso à equipe',
      g: 'Cada caso é visto com bom senso. Junte o que a pessoa contou, se houve aviso e com que antecedência. Na dúvida, leve ao Carlos ou à Dra. Kamila antes de responder.',
      p: 'Uma resposta clara, no dia combinado, vale mais do que uma resposta apressada.',
      n: ['Decidir na dúvida, sem consultar', 'Passar do dia sem dar retorno'],
      a: 'Responda ainda hoje, como combinado, e registre no Kommo o motivo e o que ficou decidido.',
      o: [] },

    silencio: { f: 'Parou de responder', t: 'Quanto tempo faz desde a última mensagem que a pessoa mandou?',
      r: 'Você viu há quanto tempo foi',
      o: [['Menos de 24 h, e já contou o que incomoda', 'silqueixa'], ['Menos de 24 h, depois de ouvir o valor', 'silvalor'], ['Menos de 24 h, depois dos horários', 'silhora'], ['Mais de 24 h', 'modelo'], ['Já retomei e continua sem resposta', 'segue']] },

    silqueixa: { f: 'Sem resposta, já contou o que incomoda',
      r: 'Você retomou pela queixa',
      m: '{nome}, reli o que você me contou sobre {queixa}, e é o tipo de coisa que a Dra. Kamila gosta de olhar com calma. Se você pudesse fazer uma pergunta a ela hoje, qual seria?',
      p: 'Mostra que a pessoa foi lida de verdade. É uma pergunta fácil de responder e que não cobra o silêncio.',
      n: ['“Conseguiu ver minha mensagem?”', '“Decidiu dar continuidade?”'],
      o: [['Fez uma pergunta', 'clinica'], ['Voltou ao valor', 'alto'], ['Quero marcar', 'marcar'], ['Continua sem resposta', 'segue']] },

    silvalor: { f: 'Sem resposta depois do valor',
      r: 'Você trocou o valor pela pessoa',
      m: '{nome}, o valor é só uma parte da conversa. O que eu mais queria saber é o que você gostaria de ver diferente. Com isso, eu te explico o que a Dra. Kamila olharia no seu caso. Por onde você começaria?',
      p: 'O preço foi a última coisa que a pessoa leu. Esta mensagem muda o assunto do valor para ela.',
      n: ['Oferecer desconto para puxar a resposta', '“Ainda tem interesse?”'],
      o: [['Contou o que incomoda', 'contou'], ['Achei caro', 'caro'], ['Agora não dá', 'momento'], ['Continua sem resposta', 'segue']] },

    silhora: { f: 'Sem resposta depois dos horários',
      r: 'Você perguntou por outro período',
      m: '{nome}, talvez os horários que te passei não combinem com a sua rotina, e tudo bem. Que período do dia costuma ser mais tranquilo para você?',
      p: 'Às vezes o silêncio é só um horário que não serviu. A mensagem oferece essa saída, e responder fica fácil.',
      n: ['Mandar os mesmos horários de novo', '“Posso liberar a vaga?”'],
      o: [['Disse o melhor período', 'novos'], ['Na verdade, é o valor', 'alto'], ['Agora não dá', 'momento'], ['Continua sem resposta', 'segue']] },

    modelo: { f: 'Mais de 24 h sem mensagem da pessoa',
      r: 'Você enviou um modelo aprovado',
      g: 'Agora só um modelo aprovado pela Meta reabre a conversa. No Kommo, escolha o que mais se aproxima do último assunto e envie uma vez só. Quando a pessoa responder, a conversa livre volta, e você continua daqui.',
      p: 'Mensagem livre depois de 24 horas não é entregue. O celular da clínica fica para emergência, pelo risco de bloqueio do número.',
      n: ['Mandar o texto pelo celular da clínica para contornar a regra'],
      o: [['Contou o que incomoda', 'contou'], ['Voltou ao valor', 'alto'], ['Quero marcar', 'marcar'], ['Agora não dá', 'momento'], ['Continua sem resposta', 'pausa', 'fim']] },

    livre: { f: 'Prefere não combinar, ou segue em silêncio',
      r: 'Você deixou a porta aberta',
      m: '{nome}, vou te deixar à vontade. Quando quiser retomar, me manda um oi por aqui, que a gente continua de onde parou.',
      p: 'Deixa a porta aberta sem nenhuma cobrança. Insistir mais do que isso afasta.',
      n: ['“Última chance”', 'Outra mensagem no dia seguinte'],
      a: 'Registre no Kommo onde a conversa parou.',
      o: [['Voltou a escrever', 'inicio']] },

    segue: { f: 'Continua sem resposta',
      r: 'Você esperou',
      t: 'Já passou de 24 h desde a última mensagem que a pessoa mandou?',
      o: [['Ainda não', 'livre'], ['Já passou', 'modelo'], ['Já enviei o modelo também', 'pausa', 'fim']] },

    pausa: { f: 'Continua sem resposta depois do modelo',
      r: 'Você deixou a conversa em pausa',
      g: 'Não há outra mensagem para enviar agora. Registre no Kommo onde a conversa parou. Se a pessoa voltar a escrever, você continua daqui.',
      p: 'Depois de um modelo sem resposta, insistir afasta. A pausa registrada deixa a retomada fácil.',
      n: ['Mandar outro modelo em seguida', 'Tentar pelo celular da clínica'],
      o: [['Voltou a escrever', 'inicio']] },

    recusa: { f: 'Não quero seguir',
      r: 'Você se despediu com gentileza',
      m: '{nome}, obrigada por me dizer com sinceridade. Respeito a sua decisão. Se um dia quiser conhecer a Dra. Kamila, me chama por aqui, que vai ser um prazer te receber.',
      p: 'Um não claro merece uma despedida bonita. Quem sai bem tratado pode voltar.',
      n: ['Perguntar o motivo de novo', 'Uma última oferta'],
      a: 'Registre no Kommo o motivo que a pessoa deu, com as palavras dela, e encerre.',
      o: [] }
  };

  // Ninguém recebe a mesma explicação duas vezes: se a resposta já saiu nesta conversa, vai a seguinte.
  const JA_FOI = { valor: 'caro', valorq: 'caro', caro: 'alto', alto: 'alto2', alto2: 'livre', gratis: 'outra', pensar: 'semdata', momento: 'semdata', semdata: 'livre' };
  // Assunto já respondido nesta conversa sai da lista de reações.
  const UMA_VEZ = ['devolve', 'contou', 'abate', 'senao', 'antecipado', 'receio', 'lembrete', 'silqueixa', 'silvalor', 'silhora'];
  // Dados que deixam de valer ao entrar no passo: horário recusado não volta para a mensagem.
  const LIMPA = { outros: ['diaA', 'diaB', 'dia'], novos: ['diaC', 'diaD', 'dia'], momento: ['quando'], semdata: ['quando'], entender: ['entender'], clinica: ['duvida'] };
  const OFERTA = /Tenho \{diaA\} e \{diaB\}/;

  const ultimo = (tr, ks) => tr.map(p => ks.includes(p.k)).lastIndexOf(true);
  // horário já escolhido e ainda de pé
  const escolhido = tr => { const i = ultimo(tr, ['fecha']); return i >= 0 && i > ultimo(tr, ['outros', 'momento', 'semdata']); };
  function destino(tr, k) {
    if (k === 'marcar' && escolhido(tr)) k = 'fecha';
    const vistos = new Set();
    while (JA_FOI[k] && tr.some(p => p.k === k) && !vistos.has(k)) { vistos.add(k); k = JA_FOI[k]; }
    return k;
  }
  // a mensagem certa para este ponto da conversa, sem repetir o que já foi dito
  function mensagem(tr, k) {
    const n = NOS[k]; if (!n.m) return '';
    let m = n.m3 && (k === 'fecha' ? escolhido(tr) : tr.some(p => p.k === k)) ? n.m3 : n.m2 && tr.some(p => /1h30/.test(p.m)) ? n.m2 : n.m;
    if (OFERTA.test(m)) {
      if (escolhido(tr)) m = m.replace(/Tenho \{diaA\}.*$/, 'O que falta para a gente confirmar {dia}?');
      else if (tr.slice(ultimo(tr, ['outros']) + 1).some(p => /\{diaA\}/.test(p.m))) m = m.replace('Tenho {diaA}', 'Ainda tenho {diaA}');
    }
    return m.replace(/R\$ /g, 'R$\u00a0');
  }
  function reacoes(tr) {
    const p = tr[tr.length - 1], fica = /confirmar \{dia\}/.test(p.m);
    return NOS[p.k].o.filter(o => !UMA_VEZ.includes(o[1]) || !tr.some(x => x.k === o[1])).map(([t, k, s]) => [fica && t === 'Escolheu um horário' ? 'Quer confirmar' : fica && t === 'Nenhum dos dois serve' ? 'Quer outro dia' : t, k, s]);
  }
  // o que costuma vir depois de cada reação, para a equipe se preparar
  const COMUM = ['Parou de responder', 'Continua sem resposta', 'Escolheu um horário', 'Nenhum dos dois serve', 'Não quero seguir'];
  function previsao(tr, k) {
    if (k === 'inicio') return [];
    const d = destino(tr, k); if (NOS[d].t) return [];
    const falas = NOS[d].o.map(o => o[0]);
    const raras = falas.filter(f => !COMUM.includes(f));
    return (raras.length ? raras : falas).slice(0, 2);
  }
  function anda(tr, v, k, fala) {
    k = destino(tr, k);
    const novo = { k, fala, m: mensagem(tr, k), antes: { ...v } }, v2 = { ...v };
    for (const c of LIMPA[k] || []) if (!(k === 'novos' && c === 'dia')) delete v2[c];
    return { tr: [...tr, novo], v: v2 };
  }
  const camposDe = m => [...new Set([...(m || '').matchAll(/\{(\w+)\}/g)].map(x => x[1]))];

  const ARVORE = { CAMPOS, INICIO, NOS, destino, mensagem, reacoes, previsao, anda, camposDe };
  if (typeof module !== 'undefined' && module.exports) module.exports = ARVORE; else raiz.ARVORE = ARVORE;
})(typeof window !== 'undefined' ? window : globalThis);
