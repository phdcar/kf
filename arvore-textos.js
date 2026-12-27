// Caminho até a consulta (Carlos, 23/12): o que a pessoa disse, a resposta e o que pode vir depois, até a consulta marcada.
// Textos da consulta aprovados pelo Carlos em 23/12; os do tratamento, do medo, das dúvidas e da agenda aguardam a aprovação dele. Lógica pura, sem rede, sem tela e sem dado de paciente; a tela fica em arvore.js.
// Cada passo: f fala; r o que a equipe fez (degrau); m mensagem; m2 quando a consulta já foi explicada nesta conversa;
// m3 quando o passo se repete; p por quê; n não dizer; a depois de enviar; al aviso; g orientação sem mensagem; t pergunta; o reações.
// Terceiro item da reação: 'fim' = encerra com elegância.
(function (raiz) {
  'use strict';
  const CAMPOS = {
    nome:    { r: 'nome', l: 'Primeiro nome', d: 'Como a pessoa gosta de ser chamada', ex: 'Alex' },
    desejo:  { r: 'o que quer alcançar', l: 'O que a pessoa quer alcançar', d: 'Com as palavras dela, sobre o que busca, não sobre o defeito', ex: 'se sentir bem com o próprio rosto' },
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
    preserva:{ r: 'o que preservar', l: 'O que quer preservar', d: 'Com as palavras que a pessoa usou', ex: 'o meu sorriso' },
    compromisso: { r: 'o compromisso', l: 'O compromisso e a data', d: 'Com as palavras que a pessoa usou', ex: 'um casamento no dia 20' },
    dia:     { r: 'horário escolhido', l: 'Horário escolhido', d: 'O que a pessoa escolheu', ex: 'terça, dia 5, às 15h' }
  };

  // assunto, falas, resumo do assunto; terceiro item da fala = detalhe que ajuda a escolher
  const INICIO = [
    ['Valor da consulta', [
      ['Quanto custa a consulta?', 'valor', 'Ainda não contou o que incomoda'],
      ['Quanto custa a consulta?', 'valorq', 'Já contou o que incomoda'],
      ['Os R$ 300 abatem do tratamento?', 'abate'],
      ['Achei caro', 'caro'],
      ['A avaliação não é gratuita?', 'gratis'],
      ['Em outro lugar não cobram', 'outra'],
      ['E se eu não fizer o tratamento?', 'senao'],
      ['Saio da consulta com o orçamento?', 'orcamento'],
      ['Por que pagar antes?', 'antecipado'],
      ['Se eu desistir, recebo de volta?', 'desistir', 'Antes de pagar']
    ], 'Preço, se abate, pagamento antes'],
    ['Valor do tratamento', [
      ['Quanto custa o tratamento?', 'tvalor', 'Ou um procedimento específico'],
      ['Achei o tratamento caro', 'tcaro'],
      ['Os R$ 300 abatem do tratamento?', 'abate'],
      ['Tem desconto? Dá para parcelar?', 'tcond'],
      ['Outra clínica cobra menos', 'tmenos']
    ], 'Preço, desconto e comparação'],
    ['Medo e insegurança', [
      ['Tenho medo de ficar artificial', 'artificial'],
      ['Dói? Tenho medo de agulha', 'dor'],
      ['Vou ficar com inchaço ou roxo?', 'roxo'],
      ['Já fiz e não gostei', 'jafez'],
      ['Não sei o que fazer no meu rosto', 'escolha'],
      ['Tenho medo de fazer', 'medo', 'Ainda não disse de quê']
    ], 'Artificial, dor, inchaço, má experiência'],
    ['Dúvida sobre o procedimento', [
      ['Quanto dura? Quantas sessões?', 'clinica', 'Também sol, treino e cuidados depois'],
      ['Dá para fazer no dia da consulta?', 'mesmodia'],
      ['Dá para avaliar por foto?', 'foto'],
      ['É cirurgia?', 'cirurgia'],
      ['Falou de sintoma, gravidez, alergia ou remédio', 'saude']
    ], 'Duração, foto, cirurgia, sintoma'],
    ['Escolha do profissional', [
      ['Estou pesquisando profissionais', 'pesquisa'],
      ['Ela é médica ou dentista?', 'credencial'],
      ['Posso ver resultados?', 'casos']
    ], 'Pesquisa, formação e resultados'],
    ['Agenda e distância', [
      ['Moro longe', 'longe'],
      ['Onde fica a clínica?', 'onde'],
      ['Não tenho tempo', 'tempo'],
      ['Tenho um evento chegando', 'evento'],
      ['Só depois das festas ou das férias', 'momento']
    ], 'Longe, sem tempo, evento, festas'],
    ['Decisão', [
      ['Quero marcar', 'marcar'],
      ['Vou pensar', 'pensar'],
      ['Preciso falar com alguém antes', 'falar'],
      ['É para outra pessoa', 'paraoutra'],
      ['Agora não dá', 'momento'],
      ['Não quero seguir', 'recusa']
    ], 'Marcar, pensar, falar com alguém'],
    ['Parou de responder', [['Parou de responder', 'silencio']]],
    ['Depois de pagar', [['Quero meu dinheiro de volta', 'devolve']]]
  ];

  const NOS = {
    qualvalor: { f: 'Quanto custa?', t: 'A pergunta é sobre a consulta ou sobre o tratamento?',
      r: 'Você viu de que valor se tratava',
      o: [['A consulta', 'valor'], ['A consulta, e já contou o que incomoda', 'valorq'], ['O tratamento ou um procedimento', 'tvalor']] },

    qualcaro: { f: 'Achei caro', t: 'O que pareceu caro foi a consulta ou o tratamento?',
      r: 'Você viu o que pareceu caro',
      o: [['A consulta', 'caro'], ['O tratamento', 'tcaro']] },

    convite: { f: 'Quer vir à consulta',
      r: 'Você apresentou a consulta e ofereceu horários',
      m2: '{nome}, então o próximo passo é a consulta com a Dra. Kamila. O valor é R$ 300, e o horário fica só seu depois do pagamento. Tenho {diaA} e {diaB}. Qual fica melhor para você?',
      m: '{nome}, então o próximo passo é a consulta: 1h30 com a Dra. Kamila, para ela estudar o seu rosto, ouvir o que você espera e planejar o seu caso. O valor é R$ 300, e o horário fica só seu depois do pagamento. Tenho {diaA} e {diaB}. Qual fica melhor para você?',
      p: 'Diz de uma vez o que é, quanto custa e quando pode ser. Quem escolhe o horário já sabe o valor e não se surpreende na hora do Pix.',
      n: ['Oferecer o horário e só depois falar do valor', 'Horário que não está livre no Faccia'],
      o: [['Escolheu um horário', 'fecha'], ['Nenhum dos dois serve', 'outros'], ['Achei caro', 'caro'], ['Os R$ 300 abatem do tratamento?', 'abate'], ['Por que pagar antes?', 'antecipado'], ['Vou pensar', 'pensar']] },

    orcamento: { f: 'Saio da consulta com o orçamento?',
      r: 'Você confirmou que o plano vem com o valor',
      m: '{nome}, sim. Você sai da consulta com o plano que a Dra. Kamila montar para o seu caso e o valor dele, com tudo explicado, para decidir com calma. O que você gostaria de mudar primeiro?',
      p: 'Um sim direto. Quem pergunta isso quer saber se a vinda resolve a dúvida, e resolve.',
      n: ['Responder só “ela monta o planejamento”', 'Adiantar um valor'],
      o: [['Contou o que incomoda', 'contou'], ['Os R$ 300 abatem do tratamento?', 'abate'], ['Quero marcar', 'marcar'], ['Vou pensar', 'pensar']] },

    desistir: { f: 'Se eu desistir, recebo de volta?',
      r: 'Você foi franca sobre imprevistos',
      m: '{nome}, você faz bem em perguntar antes. Imprevistos acontecem: se surgir algum, me avisa assim que souber, que a gente procura outro dia ou olha o seu caso com atenção. O que mais você gostaria de saber antes de reservar?',
      p: 'Trata a dúvida como cuidado, e não como desconfiança. Diz o que fazer em um imprevisto sem prometer nem negar a devolução.',
      n: ['“Não devolvemos”', '“Devolvemos sempre”', 'Mandar só a política de cancelamento'],
      al: 'Se a pessoa quiser um sim ou um não, fale com o Carlos ou com a Dra. Kamila antes de responder.',
      o: [['Quero marcar', 'marcar'], ['Os R$ 300 abatem do tratamento?', 'abate'], ['Tenho receio de pagar por Pix', 'receio'], ['Vou pensar', 'pensar']] },

    tvalor: { f: 'Quanto custa o tratamento?',
      r: 'Você explicou como se chega ao valor',
      m2: '{nome}, te explico, sim. O valor acompanha o plano que a Dra. Kamila monta para cada rosto, e por isso ela examina e ouve antes de propor. O que você gostaria de mudar primeiro?',
      m: '{nome}, te explico, sim. O valor nasce do seu plano: em 1h30 de consulta, a Dra. Kamila estuda o seu rosto, ouve o que você deseja e planeja o que faz sentido para você. O que você gostaria de mudar primeiro?',
      p: 'Não foge da pergunta e explica de onde vem o valor. Assim a pessoa entende por que o número dela só aparece com a Dra.',
      n: ['“Não passamos valor por mensagem”', 'Uma média solta, como “fica em torno de tanto”', '“Depende”, sem mais nada'],
      o: [['Contou o que gostaria de mudar', 'tcontou'], ['Só quer o número', 'texato'], ['Quero só um procedimento', 'avulso'], ['Parou de responder', 'silencio']] },

    tcontou: { f: 'Contou o que gostaria de mudar',
      r: 'Você ligou o valor ao caso da pessoa',
      m: '{nome}, obrigada por me contar. Para {queixa}, duas pessoas podem precisar de planos bem diferentes, e uma média não diria nada sobre você. Na consulta, a Dra. Kamila olha o seu caso, te explica cada escolha, e você sai com o plano e o valor dele. Tenho {diaA} e {diaB}. Qual fica melhor?',
      p: 'Um número solto assusta quem precisaria de menos e engana quem precisaria de mais. Ligado ao caso da pessoa e explicado pela Dra., o valor faz sentido.',
      n: ['Uma média, para adiantar a conversa', '“Só na consulta”, sem explicar o motivo'],
      o: [['Escolheu um horário', 'fecha'], ['Nenhum dos dois serve', 'outros'], ['Os R$ 300 abatem do tratamento?', 'abate'], ['Insiste em uma noção de valor', 'tvaria'], ['Achei a consulta cara', 'caro'], ['Vou pensar', 'pensar']] },

    tvaria: { f: 'Insiste em uma noção de valor',
      r: 'Você explicou por que o valor varia',
      m: '{nome}, eu te entendo, é bom se planejar. O valor varia mesmo: há quem faça um único cuidado e há quem siga um plano em etapas, ao longo de meses. Com a Dra. Kamila, você entende cada escolha, vê o valor do seu plano e decide com calma. O que mais pesa para você nessa decisão?',
      p: 'Diz a verdade: não existe um valor típico. E a pergunta final mostra o que está por trás da insistência, que pode ser dinheiro, receio ou comparação.',
      n: ['Uma média, um “a partir de” ou um valor fechado', 'O preço de cada procedimento, como em uma tabela'],
      o: [['Disse o que pesa', 'pesa'], ['Quero marcar', 'marcar'], ['Tem desconto? Dá para parcelar?', 'tcond'], ['Vou pensar', 'pensar'], ['Parou de responder', 'silencio']] },

    texato: { f: 'Só quer o número',
      r: 'Você explicou quem define o valor',
      m: '{nome}, é justo querer o número certo. Ele vem do que o seu rosto precisa e do que você deseja, e a Dra. Kamila só consegue definir isso olhando de perto. Você sai da consulta com o plano e o valor dele. Tenho {diaA} e {diaB}. Qual fica melhor?',
      p: 'Concorda com o pedido e mostra onde ele é atendido. A consulta passa a ser o lugar da resposta, e não um obstáculo.',
      n: ['“Só na consulta”, sem explicar o motivo', 'Arriscar um número para não perder a conversa'],
      o: [['Escolheu um horário', 'fecha'], ['Nenhum dos dois serve', 'outros'], ['Achei a consulta cara', 'caro'], ['Os R$ 300 abatem do tratamento?', 'abate'], ['Insiste em uma noção de valor', 'tvaria'], ['Vou pensar', 'pensar']] },

    tcaro: { f: 'Achei o tratamento caro',
      r: 'Você mostrou que dá para ir por etapas',
      m: '{nome}, obrigada por me dizer com franqueza. O plano da Dra. Kamila pode ser feito por etapas, no seu ritmo, começando pelo que mais importa para você. Se fosse para cuidar de uma coisa só agora, qual seria?',
      p: 'Sai do valor total e chega à prioridade da pessoa. Uma escolha menor é mais fácil de fazer.',
      n: ['“Vou ver com a doutora”', '“Está barato pelo resultado”', 'Comparar com o preço de outra clínica'],
      o: [['Disse por onde começaria', 'contou'], ['Tem desconto? Dá para parcelar?', 'tcond'], ['Continuo achando caro', 'tcaro2'], ['Agora não dá', 'momento']] },

    tcaro2: { f: 'O tratamento continua caro',
      r: 'Você separou a consulta da decisão de tratar',
      m: '{nome}, respeito isso, e você não precisa decidir nenhum tratamento agora. Dá para vir só entender, com a Dra. Kamila, o que faz diferença no seu rosto e o que pode esperar. Depois você decide se quer começar e quando. O que você gostaria de ter claro ao sair de lá?',
      p: 'Separa duas decisões que estavam juntas: conhecer o próprio caso e fazer o tratamento. A primeira é bem menor.',
      n: ['Passar um número para segurar a conversa', 'Desconto acima do combinado'],
      o: [['Disse o que quer ter claro', 'entender'], ['Agora não dá', 'momento'], ['Quero marcar', 'marcar'], ['Não quero seguir', 'recusa', 'fim']] },

    tcond: { f: 'Tem desconto? Dá para parcelar?',
      r: 'Você passou as condições do tratamento',
      m: '{nome}, dá, sim. No tratamento, à vista você tem 8% de desconto, ou pode dividir em até 12 vezes no cartão. Essas condições são só do tratamento; a consulta fica à parte. Qual das duas formas combina mais com o seu planejamento?',
      p: 'Resposta direta, com as condições reais, sem “vou verificar”. Já deixa claro que a consulta não entra nelas.',
      n: ['“12x sem juros”', '“Vou ver com a doutora”', '“Só esta semana”, se não for verdade'],
      o: [['Disse a forma que prefere', 'convite'], ['Quanto custa o tratamento?', 'tvalor'], ['Achei o tratamento caro', 'tcaro'], ['Vou pensar', 'pensar'], ['Parou de responder', 'silencio']] },

    tmenos: { f: 'Outra clínica cobra menos',
      r: 'Você mostrou o que comparar',
      m: '{nome}, vale comparar com calma. Só veja se as duas propostas falam da mesma coisa: quem avaliou o seu rosto, o que está incluído e como é o acompanhamento depois. O que mais pesa para você na hora de escolher?',
      p: 'Preços só se comparam quando a proposta é a mesma. A resposta dá esse critério sem falar mal de ninguém.',
      n: ['“Lá é mais barato porque é pior”', '“A gente cobre o preço”', 'Qualquer comentário sobre o outro profissional'],
      o: [['Disse o que pesa', 'pesa'], ['É o valor mesmo', 'tcaro'], ['Quero marcar', 'marcar'], ['Vou pensar', 'pensar']] },

    medo: { f: 'Tenho medo de fazer',
      r: 'Você acolheu e perguntou qual é o medo',
      m: '{nome}, faz sentido: é o seu rosto, e ter cuidado com ele é uma qualidade. Quando você pensa em fazer, o que mais te preocupa?',
      p: '“Medo” pode ser dor, exagero, arrependimento ou uma experiência ruim. Cada um pede uma resposta, então primeiro descubra qual é.',
      n: ['“Não precisa ter medo”', 'Adivinhar o medo e já responder'],
      o: [['Ficar artificial', 'artificial'], ['A dor ou a agulha', 'dor'], ['Inchaço ou roxo', 'roxo'], ['Escolher errado', 'escolha'], ['Já fiz e não gostei', 'jafez'], ['Uma pergunta sobre segurança', 'clinica']] },

    artificial: { f: 'Tenho medo de ficar artificial',
      r: 'Você perguntou o que a pessoa quer preservar',
      m: '{nome}, entendo bem: você quer se olhar no espelho e continuar se reconhecendo. A Dra. Kamila precisa ouvir isso antes de planejar qualquer coisa. O que você não gostaria que mudasse no seu rosto?',
      p: 'Dá nome ao medo com as palavras certas. Falar do que quer preservar devolve à pessoa o controle sobre o próprio rosto.',
      n: ['“Ninguém vai perceber”', '“Fica natural, pode confiar”', 'Qualquer promessa de resultado'],
      o: [['Disse o que quer preservar', 'preservar'], ['Posso ver resultados?', 'casos'], ['Já fiz e não gostei', 'jafez'], ['Parou de responder', 'silencio']] },

    preservar: { f: 'Disse o que quer preservar',
      r: 'Você anotou o que não deve mudar',
      m: '{nome}, já anotei para a Dra. Kamila o que você quer preservar: {preserva}. Na consulta, ela te mostra o que vê e o que propõe, e nada é feito sem você concordar. E o que você gostaria de mudar?',
      p: 'Primeiro o limite, depois o desejo. Com o limite respeitado, a pessoa se sente à vontade para dizer o que quer.',
      n: ['Dizer que anotou sem anotar no Kommo', 'Sugerir um procedimento'],
      o: [['Contou o que incomoda', 'contou'], ['Quero marcar', 'marcar'], ['Vou pensar', 'pensar']] },

    dor: { f: 'Dói? Tenho medo de agulha',
      r: 'Você acolheu e perguntou o que preocupa',
      m: '{nome}, que bom que você me contou. Quem pode falar disso com segurança é a Dra. Kamila, e ela explica cada passo antes de começar qualquer coisa. O que mais te preocupa: a agulha, a hora do procedimento ou os dias seguintes?',
      p: 'Não minimiza nem promete. Separar o medo em partes ajuda a pessoa a dizer qual é e dá à Dra. algo concreto para responder.',
      n: ['“Não dói nada”', '“É só uma picadinha”', 'Explicar anestesia'],
      o: [['Disse o que preocupa', 'clinica'], ['Quer a resposta antes de marcar', 'antes'], ['Tem alergia ou toma remédio', 'saude'], ['Quero marcar', 'marcar']] },

    roxo: { f: 'Vou ficar com inchaço ou roxo?',
      r: 'Você perguntou pelos compromissos',
      m: '{nome}, isso muda com o procedimento e com cada pessoa, e quem te diz o que esperar no seu caso é a Dra. Kamila. Para ela já considerar a sua rotina: que compromissos você tem nas próximas semanas?',
      p: 'Por trás da pergunta costuma haver uma data: trabalho, festa, viagem. Saber qual é ajuda mais do que um prazo inventado.',
      n: ['“Não fica roxo”', '“Dá para trabalhar no dia seguinte”', 'Qualquer prazo de recuperação'],
      o: [['Contou os compromissos', 'rotina'], ['Não tem nada marcado', 'convite'], ['Quer a resposta antes de marcar', 'antes'], ['Parou de responder', 'silencio']] },

    escolha: { f: 'Não sei o que fazer no meu rosto',
      r: 'Você tirou o peso da escolha',
      m: '{nome}, você não precisa chegar sabendo o nome de nenhum procedimento. Essa parte é da Dra. Kamila; a sua é contar o que vê no espelho. O que mais te incomoda quando você se olha?',
      p: 'O medo de escolher errado some quando a escolha técnica deixa de ser da pessoa. Contar o que vê, ela sabe.',
      n: ['Mandar a lista de procedimentos', '“Pelo que você falou, seria um preenchimento”'],
      o: [['Contou o que incomoda', 'contou'], ['Dá para avaliar por foto?', 'foto'], ['Tenho medo de ficar artificial', 'artificial'], ['Parou de responder', 'silencio']] },

    jafez: { f: 'Já fiz e não gostei',
      r: 'Você ouviu a frustração primeiro',
      m: '{nome}, obrigada por confiar isso a mim. Investir e não ver o que esperava deixa qualquer pessoa mais cautelosa, e com razão. O que você gostaria que fosse diferente desta vez?',
      p: 'A frustração precisa ser ouvida antes de a confiança voltar. A pergunta leva a conversa do que passou para o que a pessoa quer agora.',
      n: ['“Quem fez isso em você?”', '“Aqui isso não acontece”', 'Qualquer comentário sobre o outro profissional'],
      o: [['Disse o que quer diferente', 'entender'], ['Sente algum incômodo hoje', 'saude'], ['Tenho medo de ficar artificial', 'artificial'], ['Posso ver resultados?', 'casos']] },

    saude: { f: 'Falou de sintoma, gravidez, alergia ou remédio',
      r: 'Você levou à Dra. antes de tudo',
      m: '{nome}, obrigada por me contar. Quem orienta sobre isso é a Dra. Kamila, e eu vou levar para ela agora. Te respondo ainda hoje. Tem mais alguma coisa que ela precise saber?',
      p: 'Aqui a conversa deixa de ser sobre agendar. A pessoa precisa saber que alguém cuidou disso e quando terá resposta.',
      n: ['“Pode fazer, sim” ou “não pode”', '“É normal”', 'Falar de valor ou de horário agora'],
      al: 'Leve à Dra. Kamila antes de qualquer outra mensagem. Se a pessoa descrever algo forte ou que está piorando, ligue para a Dra. na hora.',
      a: 'Registre no Kommo o que a pessoa contou e responda ainda hoje, com as palavras da Dra.',
      o: [['A Dra. orientou, e a pessoa quer vir', 'convite'], ['A Dra. pediu para esperar', 'semdata']] },

    foto: { f: 'Dá para avaliar por foto?',
      r: 'Você explicou o que a foto não mostra',
      m: '{nome}, a foto ajuda a começar, mas não mostra a pele de perto nem o rosto em movimento, e é nisso que a Dra. Kamila se baseia para planejar. O que você gostaria que ela olhasse primeiro?',
      p: 'Explica o motivo em uma frase, sem parecer regra. A pergunta aproveita a vontade de mostrar o rosto para falar da queixa.',
      n: ['“Pela foto, parece que você precisa de…”', 'Comentar a foto que a pessoa mandou'],
      o: [['Contou o que incomoda', 'contou'], ['Mora longe', 'longe'], ['Quero marcar', 'marcar'], ['Vou pensar', 'pensar']] },

    cirurgia: { f: 'É cirurgia?',
      r: 'Você disse que a clínica não faz cirurgia',
      m: '{nome}, não, a clínica não faz cirurgia. A Dra. Kamila trabalha com harmonização facial, sem cortes, e na consulta ela te diz com franqueza até onde dá para chegar assim no seu caso. O que você gostaria de mudar?',
      p: 'A resposta vem na primeira frase. Quem tinha receio de cirurgia respira, e quem queria uma descobre logo.',
      n: ['Responder “depende”', '“Fica igual a uma cirurgia”'],
      o: [['Contou o que incomoda', 'contou'], ['Quero mesmo uma cirurgia', 'cirurgia2'], ['Quero marcar', 'marcar']] },

    cirurgia2: { f: 'Quero mesmo uma cirurgia',
      r: 'Você foi franca e deixou a escolha livre',
      m: '{nome}, então prefiro te dizer com franqueza: cirurgia a gente não faz, e um cirurgião plástico é quem pode te orientar. Se quiser entender antes o que é possível sem cortes, a Dra. Kamila te recebe. O que faz mais sentido para você agora?',
      p: 'A franqueza vale mais do que uma consulta marcada por engano. Nas conversas lidas, quem queria cirurgia não mudou de ideia.',
      n: ['Insistir', '“Você não precisa de cirurgia”', 'Indicar um nome sem combinar com a Dra.'],
      a: 'Se a escolha for a cirurgia, registre no Kommo “Procedimento cirúrgico”.',
      o: [['Quer entender sem cirurgia', 'convite'], ['Prefere a cirurgia', 'recusa', 'fim']] },

    mesmodia: { f: 'Dá para fazer no dia da consulta?',
      r: 'Você explicou que a Dra. decide no dia',
      m: '{nome}, pode acontecer, sim. Depois de te avaliar, a Dra. Kamila diz se o seu caso permite, e você decide se quer começar ali ou voltar outro dia. O que você gostaria de cuidar primeiro?',
      p: 'Mostra que é possível sem prometer. Em uma das conversas lidas, foi isso que destravou a marcação.',
      n: ['“Você já sai com tudo feito”', 'Prometer antes de a Dra. avaliar'],
      o: [['Contou o que incomoda', 'contou'], ['Quanto custa o tratamento?', 'tvalor'], ['Quero marcar', 'marcar']] },

    pesquisa: { f: 'Estou pesquisando profissionais',
      r: 'Você perguntou o critério da escolha',
      m: '{nome}, faz muito bem, é o seu rosto. Enquanto pesquisa, repare em quem vai te avaliar e se essa pessoa explica tudo antes de propor qualquer coisa. O que é mais importante para você nessa escolha?',
      p: 'Trata a pesquisa como sinal de cuidado. O critério que a pessoa disser vira o motivo para ela vir conferir.',
      n: ['“Você já segue a nossa página?”', '“A Dra. é a melhor de Salvador”'],
      o: [['Disse o que pesa', 'pesa'], ['Ela é médica ou dentista?', 'credencial'], ['Posso ver resultados?', 'casos'], ['Outra clínica cobra menos', 'tmenos'], ['Parou de responder', 'silencio']] },

    credencial: { f: 'Ela é médica ou dentista?',
      r: 'Você apresentou a Dra. Kamila',
      m: '{nome}, a Dra. Kamila é cirurgiã-dentista, com título de especialista em harmonização facial, e se dedica ao rejuvenescimento do rosto. É ela mesma quem te avalia e planeja o seu caso. O que mais você gostaria de saber sobre ela?',
      p: 'Resposta exata, na primeira frase. Quem responde sem rodeio sobre a formação transmite segurança.',
      n: ['Mudar de assunto', '“Ela é médica”', 'Inventar cursos ou tempo de formação'],
      o: [['Posso ver resultados?', 'casos'], ['Disse o que pesa na escolha', 'pesa'], ['Tem uma dúvida clínica', 'clinica'], ['Quero marcar', 'marcar']] },

    casos: { f: 'Posso ver resultados?',
      r: 'Você mostrou casos autorizados',
      m: '{nome}, posso te mostrar casos de pacientes que autorizaram a imagem. Cada rosto responde de um jeito, então eles servem como referência, e não como promessa. Olhando para eles, o que mais chama a sua atenção?',
      p: 'A pessoa vê o trabalho sem ouvir promessa. O que ela notar nas fotos costuma ser o que quer mudar em si.',
      n: ['“O seu vai ficar assim”', 'Foto sem autorização de imagem', 'Contar a história de outra paciente'],
      al: 'Envie só casos com autorização de imagem e liberados pela Dra. Kamila. Se não houver um da mesma queixa, não envie outro no lugar: convide para a consulta.',
      o: [['Contou o que incomoda', 'contou'], ['Tenho medo de ficar artificial', 'artificial'], ['Quero marcar', 'marcar'], ['Parou de responder', 'silencio']] },

    onde: { f: 'Onde fica a clínica?',
      r: 'Você deu o endereço e perguntou de onde vem',
      m: '{nome}, ficamos no Horto Florestal, em Salvador: Rua Waldemar Falcão, 979, Edifício Horto Office. De onde você viria?',
      p: 'O endereço sozinho encerra a conversa. A pergunta mantém o assunto vivo e mostra se a distância pesa.',
      n: ['Mandar só o endereço', '“É pertinho”'],
      o: [['Mora em Salvador', 'convite'], ['Mora longe', 'longe'], ['Parou de responder', 'silencio']] },

    longe: { f: 'Moro longe',
      r: 'Você perguntou quando a pessoa vem a Salvador',
      m: '{nome}, então vamos fazer a viagem valer a pena: a gente combina a consulta com um dia em que você já venha a Salvador. Se a Dra. Kamila avaliar que é possível, dá até para começar o tratamento na mesma vinda. Quando você costuma vir?',
      p: 'Para quem mora longe, a viagem pesa mais do que o valor. A resposta tira esse peso e usa uma vinda que já ia acontecer.',
      n: ['Encerrar porque é longe', 'Garantir que sai com o tratamento feito'],
      o: [['Disse quando vem', 'convite'], ['Não sabe quando vem', 'semdata'], ['Dá para avaliar por foto?', 'foto'], ['Parou de responder', 'silencio']] },

    tempo: { f: 'Não tenho tempo',
      r: 'Você perguntou pelo dia mais leve',
      m: '{nome}, imagino a correria. A consulta tem hora marcada e cabe em uma vinda só, então a gente procura o dia que menos atrapalha a sua rotina. Que dia da semana costuma ser mais leve para você?',
      p: 'Reconhece a rotina e pede uma resposta fácil. O dia que a pessoa disser já orienta os horários.',
      n: ['“É rapidinho”', '“Todo mundo arruma tempo para o que quer”'],
      o: [['Disse o melhor dia', 'convite'], ['Só mais para a frente', 'momento'], ['Parou de responder', 'silencio']] },

    evento: { f: 'Tenho um evento chegando',
      r: 'Você perguntou a data do evento',
      m: '{nome}, que bom que você já me contou. Quem diz o que dá para fazer até lá, e o que é melhor deixar para depois, é a Dra. Kamila. Que data é essa?',
      p: 'A data orienta tudo e cria uma urgência verdadeira, que é da pessoa, e não da clínica.',
      n: ['“Dá tempo, sim”', 'Qualquer prazo de recuperação'],
      o: [['Disse a data', 'rotina'], ['Ainda não tem data certa', 'convite'], ['Parou de responder', 'silencio']] },

    rotina: { f: 'Contou os compromissos',
      r: 'Você anotou as datas para a Dra.',
      m: '{nome}, já anotei para a Dra. Kamila: {compromisso}. Ela considera isso antes de sugerir qualquer data para o tratamento. O que você gostaria de cuidar primeiro?',
      p: 'A pessoa percebe que a agenda dela será respeitada, e a conversa volta ao que ela quer cuidar.',
      n: ['Dizer se dá tempo ou não', 'Dizer que anotou sem anotar no Kommo'],
      a: 'Registre a data no Kommo. Se ela estiver próxima, ofereça os primeiros horários livres da agenda.',
      o: [['Contou o que incomoda', 'contou'], ['Quer saber se dá tempo', 'clinica'], ['Quero marcar', 'marcar']] },

    paraoutra: { f: 'É para outra pessoa',
      r: 'Você perguntou o que essa pessoa deseja',
      m: '{nome}, que bonito esse cuidado. Na consulta, a Dra. Kamila ouve essa pessoa com calma e olha o rosto de perto, sem compromisso de tratar. O que ela costuma dizer que gostaria de mudar?',
      p: 'Quem escreve é quem vai levar a notícia. A pergunta mostra se o desejo é mesmo da outra pessoa.',
      n: ['Pedir foto e sugerir um procedimento', 'Tratar como se a decisão fosse de quem escreve'],
      o: [['Contou o que a pessoa deseja', 'levar'], ['Quer fazer uma surpresa', 'levar'], ['Parou de responder', 'silencio']] },

    levar: { f: 'Contou o que a pessoa deseja',
      r: 'Você entregou a explicação para levar',
      m2: '{nome}, para você levar a resposta pronta: é uma consulta com a própria Dra. Kamila, por R$ 300, para entender o caso antes de escolher qualquer tratamento. Quando vocês vão conversar sobre isso?',
      m: '{nome}, para você levar a resposta pronta: é uma consulta de 1h30 com a própria Dra. Kamila, por R$ 300, para entender o caso antes de escolher qualquer tratamento. Quando vocês vão conversar sobre isso?',
      p: 'Entrega tudo em uma mensagem que pode ser encaminhada. A pergunta combina o retorno, para a conversa não depender de alguém se lembrar.',
      n: ['Esperar que a pessoa procure de novo', 'Deixar sem data'],
      o: [['Disse quando vão conversar', 'retorno'], ['A pessoa já quer marcar', 'marcar'], ['Não sabe quando', 'semdata'], ['Parou de responder', 'silencio']] },

    valor: { f: 'Quanto custa a consulta?',
      r: 'Você passou o valor e o que está nele',
      m: '{nome}, a consulta com a Dra. Kamila é R$ 300. São 1h30 só para você: ela estuda o seu rosto de perto, ouve o que você deseja e planeja o que faz sentido para o seu caso. O que te fez procurar a Dra. agora?',
      p: 'Quem pergunta o preço recebe o preço, na mesma mensagem e sem rodeio. A pergunta final traz o motivo da procura, que é o que dá sentido ao valor.',
      n: ['“Não passamos valor por mensagem”', '“São só R$ 300”'],
      o: [['Contou o que incomoda', 'contou'], ['Achei caro', 'caro'], ['A avaliação não é gratuita?', 'gratis'], ['Os R$ 300 abatem do tratamento?', 'abate'], ['Parou de responder', 'silencio']] },

    valorq: { f: 'Quanto custa a consulta?',
      r: 'Você ligou o valor ao que incomoda',
      m2: '{nome}, é por aí que a Dra. Kamila começa: ela olha de perto o que você busca, ouve o que você deseja e planeja o seu caso. O valor da consulta é R$ 300. O que você mais quer entender nesse dia?',
      m: '{nome}, é por aí que a Dra. Kamila começa: são 1h30 só para você, para ela olhar de perto o que você busca, ouvir o que você deseja e planejar o seu caso. O valor da consulta é R$ 300. O que você mais quer entender nesse dia?',
      p: 'O valor chega ligado ao que a pessoa já contou. Nas conversas lidas em que o valor apareceu e a consulta foi marcada, a equipe tinha falado da queixa antes.',
      n: ['O valor sozinho, sem retomar o que a pessoa contou', 'Um procedimento, antes de a Dra. avaliar'],
      o: [['Disse o que quer entender', 'entender'], ['Achei caro', 'caro'], ['Os R$ 300 abatem do tratamento?', 'abate'], ['Quero marcar', 'marcar'], ['Parou de responder', 'silencio']] },

    resumo: { f: 'Resumo do que a pessoa disse',
      r: 'Você devolveu o que a pessoa busca, com as palavras dela, e perguntou se era isso',
      m: '{nome}, pelo que você me contou, o que você busca é {desejo}. É esse o caminho que você imagina?',
      m3: '{nome}, obrigada por me corrigir. Então o que você quer alcançar é {desejo}, e quero entender isso do seu jeito.',
      p: 'Mostra que a equipe entendeu o objetivo da pessoa, sem apontar defeito nem comentar idade. Falar do que ela quer alcançar deixa a conversa leve e abre espaço para a consulta, onde a Dra. Kamila mostra o caminho.',
      n: ['Repetir de volta o defeito ou a queixa', 'Comentar idade ou dizer que “é normal”', 'Resumo de modelo, com frases prontas de vendedor', 'Oferecer horário antes de a pessoa se reconhecer no resumo'],
      o: [['Isso mesmo', 'contou'], ['Corrigiu', 'corrige'], ['Vou pensar', 'pensar'], ['Parou de responder', 'silencio']] },
    corrige: { f: 'Corrigiu o resumo',
      r: 'Você convidou a pessoa a contar do jeito dela',
      m: 'Conta do seu jeito, sem pressa: como você imagina se sentir depois?',
      m3: 'Pode me contar com as suas palavras? Quero entender o que você busca.',
      p: 'A correção mostra que a pessoa quer ser entendida. Não propõe nada ainda: a equipe volta ao resumo com o que ouviu.',
      n: ['Oferecer horário depois de uma correção', 'Dizer “eu entendo” sem ter entendido'],
      o: [['Disse o que busca', 'resumo'], ['Vou pensar', 'pensar']] },
    contou: { f: 'Contou o que incomoda',
      r: 'Você retomou a queixa e ofereceu horários',
      m: 'Obrigada por me contar, {nome}. A Dra. Kamila vai olhar com calma o que você busca e ouvir o que você espera, antes de sugerir qualquer caminho. Tenho {diaA} e {diaB}. Qual combina mais com a sua rotina?',
      p: 'A pessoa abriu uma porta. A resposta entra por ela: retoma o que a pessoa busca, mostra o que a consulta faz por isso e oferece o horário.',
      n: ['“Entendi” e já mandar os horários', '“Isso é fácil de resolver”'],
      o: [['Escolheu um horário', 'fecha'], ['Nenhum dos dois serve', 'outros'], ['Achei caro', 'caro'], ['Tem uma dúvida clínica', 'clinica'], ['Os R$ 300 abatem do tratamento?', 'abate'], ['Vou pensar', 'pensar']] },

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
      o: [['Disse o que quer ter claro', 'entender'], ['Continuo achando alto', 'alto'], ['Agora não dá', 'momento'], ['Os R$ 300 abatem do tratamento?', 'abate'], ['Parou de responder', 'silencio']] },

    alto: { f: 'Continuo achando alto',
      r: 'Você mostrou que a consulta evita gasto errado',
      m: '{nome}, respeito o seu cuidado com o que investe, e é justamente para isso que a consulta serve. Antes de gastar com qualquer procedimento, você descobre com a Dra. o que vale a pena para o seu rosto e o que dá para deixar de lado. O que faria essa consulta valer a pena para você?',
      p: 'Segunda resposta, firme e gentil. O cuidado com o dinheiro, que era o motivo para não vir, vira o motivo para vir.',
      n: ['Repetir a mesma explicação', 'Encerrar aqui: ainda não houve um não'],
      o: [['Disse o que faria valer', 'entender'], ['Os R$ 300 abatem do tratamento?', 'abate'], ['Agora não dá', 'momento'], ['Quero marcar', 'marcar'], ['Não quero seguir', 'recusa', 'fim']] },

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
      o: [['Contou o que incomoda', 'contou'], ['Em outro lugar não cobram', 'outra'], ['Os R$ 300 abatem do tratamento?', 'abate'], ['Continuo achando alto', 'alto'], ['Parou de responder', 'silencio']] },

    abate: { f: 'Os R$ 300 abatem do tratamento?',
      r: 'Você explicou quando o valor entra no tratamento',
      m: '{nome}, sim: o valor da consulta entra no tratamento completo que a Dra. montar para você. Se a escolha for um procedimento avulso, a consulta fica à parte. O que você gostaria de mudar primeiro?',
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
      o: [['Escolheu um horário', 'fecha'], ['Se eu desistir, recebo de volta?', 'desistir'], ['Tenho receio de pagar por Pix', 'receio'], ['Nenhum dos dois serve', 'outros'], ['Continuo achando alto', 'alto']] },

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
      o: [['É o valor', 'alto'], ['Os R$ 300 abatem do tratamento?', 'abate'], ['É medo ou dúvida clínica', 'clinica'], ['É o horário', 'outros'], ['Só preciso de tempo', 'semdata'], ['Parou de responder', 'silencio'], ['Não quero seguir', 'recusa', 'fim']] },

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
      o: [['Escolheu um horário', 'fecha'], ['Nenhum dos dois serve', 'outros'], ['Os R$ 300 abatem do tratamento?', 'abate'], ['Por que pagar antes?', 'antecipado'], ['Parou de responder', 'silencio']] },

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
      o: [['Pagou', 'confirmado'], ['Ainda não pagou', 'lembrete'], ['Os R$ 300 abatem do tratamento?', 'abate'], ['Tenho receio de pagar por Pix', 'receio'], ['Parou de responder', 'silencio']] },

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
      o: [['Contou o que incomoda', 'contou'], ['Achei caro', 'caro'], ['Os R$ 300 abatem do tratamento?', 'abate'], ['Agora não dá', 'momento'], ['Continua sem resposta', 'segue']] },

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
  const JA_FOI = { valor: 'caro', valorq: 'caro', caro: 'alto', alto: 'alto2', alto2: 'livre', gratis: 'outra', pensar: 'semdata', momento: 'semdata', semdata: 'livre', tcaro: 'tcaro2', tcaro2: 'alto2' };
  // Assuntos em que a conversa pode chegar ao horário sem o valor da consulta ter sido dito. Até lá, o caminho passa por ele.
  const ANTES_DO_VALOR = ['tvalor', 'tcontou', 'orcamento', 'tvaria', 'tcaro', 'tcond', 'tmenos', 'medo', 'artificial', 'dor', 'roxo', 'escolha', 'jafez', 'saude', 'foto', 'cirurgia', 'mesmodia', 'pesquisa', 'credencial', 'casos', 'onde', 'longe', 'tempo', 'evento', 'paraoutra'];
  const SEM_VALOR = { marcar: 'convite', contou: 'valorq', caro: 'tcaro', alto: 'tcaro', outra: 'tmenos' };
  // Assunto já respondido nesta conversa sai da lista de reações.
  const UMA_VEZ = ['devolve', 'desistir', 'orcamento', 'tvaria', 'antes', 'tvalor', 'texato', 'tcond', 'tmenos', 'artificial', 'dor', 'roxo', 'escolha', 'jafez', 'saude', 'foto', 'mesmodia', 'credencial', 'casos', 'longe', 'contou', 'abate', 'senao', 'antecipado', 'receio', 'lembrete', 'silqueixa', 'silvalor', 'silhora'];
  // Dados que deixam de valer ao entrar no passo: horário recusado não volta para a mensagem.
  const LIMPA = { outros: ['diaA', 'diaB', 'dia'], novos: ['diaC', 'diaD', 'dia'], momento: ['quando'], semdata: ['quando'], entender: ['entender'], clinica: ['duvida'] };
  const OFERTA = /Tenho \{diaA\} e \{diaB\}/;

  const ultimo = (tr, ks) => tr.map(p => ks.includes(p.k)).lastIndexOf(true);
  // horário já escolhido e ainda de pé
  const escolhido = tr => { const i = ultimo(tr, ['fecha']); return i >= 0 && i > ultimo(tr, ['outros', 'momento', 'semdata']); };
  const disse = (tr, re) => tr.some(p => re.test(p.m));
  const faltaValor = (tr, k) => !disse(tr, /R\$/) && (tr.length ? tr.some(p => ANTES_DO_VALOR.includes(p.k)) : k === 'clinica');
  function destino(tr, k) {
    // roteiro "Isso mesmo" (27/12): antes de propor qualquer coisa, a pessoa confirma o resumo do que disse
    if (k === 'contou' && !tr.some(p => p.k === 'resumo')) return 'resumo';
    // depois de duas rodadas de correção, o resumo não volta: segue para a consulta com o que foi dito
    if (k === 'resumo' && tr.filter(p => p.k === 'resumo').length >= 2) k = 'contou';
    if (faltaValor(tr, k)) k = SEM_VALOR[k] || k;
    else if (k === 'convite') k = 'marcar';
    if (k === 'alto' && tr.some(p => p.k === 'tcaro2')) k = 'alto2';
    if (k === 'marcar' && escolhido(tr)) k = 'fecha';
    const vistos = new Set();
    while (JA_FOI[k] && tr.some(p => p.k === k) && !vistos.has(k)) { vistos.add(k); k = JA_FOI[k]; }
    return k;
  }
  // pergunta que a pessoa já ouviu nesta conversa: entra outra no lugar
  const TROCA = [
    [/[^.!?:]*(mudar|cuidar|olhasse)( primeiro)?\?$/, [' O que mais você gostaria de saber antes de marcar?', ' Que outra dúvida eu posso esclarecer para você?']],
    [/[^.!?:]*ter claro ao sair de lá\?$/, [' O que faria essa consulta valer a pena para você?']]
  ];
  function semRepetir(tr, m) {
    for (const [re, outras] of TROCA) if (re.test(m) && disse(tr, re)) { const o = outras.find(x => !tr.some(p => p.m.endsWith(x))); if (o) return m.replace(re, o); }
    return m;
  }
  // a mensagem certa para este ponto da conversa, sem repetir o que já foi dito
  function mensagem(tr, k) {
    const n = NOS[k]; if (!n.m) return '';
    let m = n.m3 && (k === 'fecha' ? escolhido(tr) : tr.some(p => p.k === k)) ? n.m3 : n.m2 && (disse(tr, /1h30/) || (disse(tr, /R\$/) && /R\$/.test(n.m))) ? n.m2 : n.m;
    if (OFERTA.test(m)) {
      if (faltaValor(tr, k) && !/R\$/.test(m)) m = m.replace('Tenho {diaA}', 'O valor da consulta é R$ 300. Tenho {diaA}');
      if (escolhido(tr)) m = m.replace(/Tenho \{diaA\}.*$/, 'O que falta para a gente confirmar {dia}?');
      else if (tr.slice(ultimo(tr, ['outros']) + 1).some(p => /\{diaA\}/.test(p.m))) m = m.replace('Tenho {diaA}', 'Ainda tenho {diaA}');
    }
    if (k === 'novos' && faltaValor(tr, k)) m = m.replace('{diaD}.', '{diaD}. O valor da consulta é R$ 300.');
    m = semRepetir(tr, m);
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
