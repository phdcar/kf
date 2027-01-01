// Saídas prontas para as objeções das pacientes (Clínica KF).
// Mesmo formato da resposta do "Pergunte à IA": conduta, abordagens (nome, base, mensagem), recomendada, porque, nao_diga, proximo_passo.
// [Nome] vira o primeiro nome da paciente quando há uma paciente no contexto. [dia A], [dia B] e [hora] são horários livres reais do Faccia.
// Base: regras do manual (por mensagem só o valor da consulta, depois de explicar o que ela entrega; valor de tratamento só na avaliação, com a Dra. Kamila (Carlos, 28/12); consulta de R$ 300 paga antes, que abate se a pessoa fizer ou fechar qualquer procedimento no dia da consulta, inclusive só botox (Carlos, 31/12), sem "taxa"; desconto e parcela só se a pessoa perguntar: 8% à vista ou até 12x no cartão, nunca "sem juros" (Carlos, 31/12)),
// Cada fala de quem ainda não veio tem uma resposta só, no Caminho até a consulta (arvore-textos.js, 23/12): arvore = passo de lá.
// so_consulta = os textos ficam só lá, e aqui restam a conduta e os limites que a IA usa; sem ele, os textos daqui servem à lista da Deise.
// arquivo 03-objecoes-respostas-kf (29/11) e as referências do Pergunte à IA. Textos revisados com a Humanizer.
window.OBJECOES = [
  // ---------- Valor ----------
  {
    id: 'preco', tema: 'Valor', quem: 'Renata e Deise', titulo: 'Quanto custa?', titulo_lista: 'Quanto custa o tratamento?', arvore: 'qualvalor',
    falas: ['quanto custa', 'quanto fica', 'qual o valor', 'qual valor', 'preco', 'preço', 'quanto e o', 'quanto é o', 'valor do', 'valor aproximado', 'media de valor', 'média de valor'],
    conduta: 'Valor de tratamento não vai por mensagem: nem número, nem faixa. Primeiro entenda o que a pessoa quer. Depois explique o que a consulta com a Dra. Kamila entrega. Só então diga o valor da consulta. O investimento do tratamento varia de um rosto para outro e só a avaliação define.',
    abordagens: [
      { nome: 'Entender primeiro', base: 'Passo 1 · Entrevista motivacional: pergunta aberta', mensagem: '[Nome], para te orientar melhor: o que você gostaria de cuidar, e como imagina o resultado?' },
      { nome: 'O que a consulta entrega', base: 'Passo 2 · Dixon e Toman: mostrar o que a pessoa recebe', mensagem: '[Nome], o investimento depende do plano, e o plano a Dra. Kamila monta com você na consulta: 1h30 olhando o seu rosto, o que você deseja e o que cabe no seu momento. O que você mais gostaria de resolver nesse dia?' },
      { nome: 'Valor da consulta', base: 'Passo 3 · regra do Carlos: o único valor por mensagem', mensagem: '[Nome], só a Dra. Kamila, olhando o seu rosto, sabe o que vai fazer diferença para você. A consulta é R$ 300. Qual horário fica melhor, [dia A] ou [dia B]?' },
    ],
    recomendada: 0,
    porque: 'Quem pergunta o preço ainda não sabe o que precisa. Mostrar interesse e explicar a consulta faz a própria pessoa perceber que o valor real só aparece na avaliação. Um passo de cada vez, conforme a conversa.',
    nao_diga: ['"Não passamos valor por mensagem" (seco demais)', 'Valor, faixa ou média de tratamento', 'Preço por seringa ou por ml', 'O valor da consulta antes de explicar o que ela entrega'],
    proximo_passo: 'Registre no Kommo o que a pessoa respondeu em cada passo. Valor de tratamento, só na clínica.',
  },
  {
    id: 'caro', tema: 'Valor', quem: 'Renata e Deise', titulo: 'Achei caro', titulo_lista: 'Achei o tratamento caro', arvore: 'qualcaro',
    falas: ['caro', 'orcamento', 'orçamento', 'sem dinheiro', 'nao tenho condic', 'não tenho condic', 'apertad', 'puxado'],
    conduta: 'Descubra se o que pesa é o momento ou o valor. Se for o valor, volte ao que a consulta entrega. Se a pessoa perguntar por desconto ou parcela: diga com gentileza que as condições são conversadas na clínica, depois da avaliação, sem negociar por mensagem. Se for o momento, combine uma data.',
    abordagens: [
      { nome: 'Acolher', base: 'Entrevista motivacional: pergunta aberta', mensagem: '[Nome], obrigada por me falar com sinceridade. O que pesa mais para você agora, o momento ou o valor?' },
      { nome: 'Valor', base: 'SPIN: implicação', mensagem: '[Nome], você me contou que [a queixa] te incomoda há um tempo. Quero entender o que é prioridade para você agora: como isso pesa no seu dia a dia?' },
      { nome: 'Na clínica', base: 'Regra do Carlos (28/12): condições só na clínica', mensagem: '[Nome], entendo. Na consulta, a Dra. Kamila monta o plano com você, dentro do que cabe no seu momento, e é lá que as condições são conversadas. O que você gostaria de sair sabendo da consulta?' },
      { nome: 'Firme', base: 'Plano se-então (Gollwitzer)', mensagem: '[Nome], tudo bem, o momento certo é o seu. Qual dia fica bom para eu te chamar de novo e a gente ver isso com calma?' },
    ],
    recomendada: 0,
    porque: '"Achei caro" muitas vezes esconde uma dúvida sobre o resultado. A pergunta com duas opções mostra o que pesa, sem pressionar.',
    nao_diga: ['Oferecer desconto ou parcela sem a pessoa perguntar', '"Vou ver com a doutora"', '"Está barato perto do resultado"', 'Comparar com o preço de outra clínica'],
    proximo_passo: 'Se for o momento, crie a tarefa no Kommo com a data combinada. Se for o valor, quem conversa é a Dra. Kamila ou a Deise, na clínica.',
  },
  {
    id: 'consulta-paga', tema: 'Valor', quem: 'Renata', titulo: 'Pensei que a avaliação fosse grátis', arvore: 'gratis', so_consulta: true,
    falas: ['gratis', 'grátis', 'gratuit', 'pagar a consulta', 'pagar consulta', 'avaliacao', 'avaliação', 'cobra a consulta', 'consulta paga'],
    conduta: 'Mostre o que a consulta entrega antes de repetir o valor. Se a pessoa recusar com clareza, agradeça e registre o motivo.',
    abordagens: [
      { nome: 'Valor', base: 'Dixon e Toman: mostrar o que a pessoa recebe' },
      { nome: 'Acolher', base: 'Voss: antecipar o que a pessoa pensa' },
      { nome: 'Firme', base: 'Regra KF' },
    ],
    recomendada: 0,
    porque: 'Quem esperava avaliação grátis ainda não sabe o que a consulta entrega. Falar das 1h30, das fotos e do plano antes do valor muda a comparação. Se ainda houver hesitação, diga que os R$ 300 abatem se a pessoa fizer ou fechar o procedimento no dia da consulta.',
    nao_diga: ['"Taxa de avaliação"', '"É política da clínica"', '"Abate", sem dizer a condição', 'Mandar o Pix e aceitar o não sem dizer quando o valor abate'],
    proximo_passo: 'Se a pessoa recusar o valor, registre o motivo "Não quis pagar a consulta" e deixe a porta aberta.',
  },
  {
    id: 'abate', tema: 'Valor', quem: 'Renata e Deise', titulo: 'Os R$ 300 abatem do tratamento?', arvore: 'abate', so_consulta: true,
    falas: ['abate', 'abatid', 'desconta', 'credito', 'crédito', 'entra no tratamento', 'usado no tratamento'],
    conduta: 'Resposta curta: abate se a pessoa fizer ou fechar qualquer procedimento no dia da consulta, inclusive só botox. Quem prefere decidir depois sai com o plano, e a consulta fica à parte.',
    abordagens: [
      { nome: 'Firme', base: 'Regra KF' },
      { nome: 'Valor', base: 'Dixon e Toman: mostrar o que a pessoa recebe' },
    ],
    recomendada: 0,
    porque: 'Uma resposta curta e sem rodeio passa segurança. Emendar com dois horários leva a conversa para a decisão.',
    nao_diga: ['"Abate", sem dizer a condição', 'Usar o prazo para apressar a decisão', '"Vira crédito para o que você quiser"', '"É só uma taxa"'],
    proximo_passo: 'Promessa antiga de abatimento, feita antes de 19/11, é honrada. Nesse caso avise a Dra. Kamila.',
  },
  {
    id: 'promocao', tema: 'Valor', quem: 'Renata e Deise', titulo: 'Tem desconto ou promoção?', arvore: 'tcond',
    falas: ['desconto', 'promocao', 'promoção', 'black friday', 'condicao especial', 'condição especial'],
    conduta: 'Responda na hora que as condições são conversadas na clínica, depois da avaliação. Depois volte para o que a pessoa quer cuidar.',
    abordagens: [
      { nome: 'Direta', base: 'Regra do Carlos (28/12)', mensagem: '[Nome], as condições são conversadas na clínica, depois da avaliação com a Dra. Kamila, quando já sabemos o que faz sentido para você. O que você gostaria de cuidar primeiro?' },
      { nome: 'Valor', base: 'SPIN: benefício dito pela pessoa', mensagem: '[Nome], as condições são conversadas na clínica, e o plano da Dra. pode ser feito por etapas, no seu ritmo. O que você gostaria de ver de diferente no espelho?' },
    ],
    recomendada: 0,
    porque: 'Quem pergunta e recebe a resposta na hora confia mais. A pergunta logo depois devolve a conversa para o que a pessoa quer.',
    nao_diga: ['"A KF não trabalha com promoção" (seco demais)', '"Vou ver com a doutora"', '"12x sem juros"', '"Essa semana tem uma condição especial"', 'Outro percentual ou mais parcelas'],
    proximo_passo: 'Leve a conversa para a consulta. Pedido de condição diferente dessa vai para a Dra. Kamila ou a Deise.',
  },

  // ---------- Decisão ----------
  {
    id: 'pensar', tema: 'Decisão', quem: 'Renata e Deise', titulo: 'Vou pensar', titulo_lista: 'Vou pensar no tratamento', arvore: 'pensar',
    falas: ['vou pensar', 'pensar', 'vou ver', 'te falo', 'te aviso', 'depois te respondo'],
    conduta: 'Não rebata. Pergunte o que a pessoa quer pensar. Se a pessoa não disser, combine o dia de retorno.',
    abordagens: [
      { nome: 'Acolher', base: 'Entrevista motivacional: reflexão', mensagem: '[Nome], claro, a decisão é sua e merece calma. Para eu te ajudar com o que estiver faltando, o que você gostaria de pensar melhor?' },
      { nome: 'Valor', base: 'SPIN: benefício dito pela pessoa', mensagem: '[Nome], você me contou que [a queixa] te incomoda. Quando você imagina isso resolvido, o que muda para você?' },
      { nome: 'Firme', base: 'Plano se-então (Gollwitzer)', mensagem: '[Nome], combinado. Qual dia fica bom para eu te chamar de novo e saber o que você decidiu?' },
    ],
    recomendada: 0,
    porque: '"Vou pensar" quase sempre guarda uma dúvida que a pessoa ainda não disse. Perguntar o que falta, sem rebater, traz essa dúvida para a conversa.',
    nao_diga: ['"Pensar em quê?"', '"A agenda está acabando" (se não for real)', '"Fico à disposição"'],
    proximo_passo: 'Sem resposta, crie a tarefa no Kommo com a data combinada. Nas conversas da Renata, quem combinou data agendou (5 de 5).',
  },
  {
    id: 'alguem', tema: 'Decisão', quem: 'Renata e Deise', titulo: 'Preciso falar com alguém', titulo_lista: 'Falar com alguém sobre o tratamento', arvore: 'falar',
    falas: ['marido', 'esposo', 'namorad', 'minha mae', 'minha mãe', 'minha filha', 'meu filho', 'falar com', 'conversar com', 'nao quer', 'não quer'],
    conduta: 'Respeite a outra pessoa e ajude a paciente a chegar preparada nessa conversa. Combine o dia do retorno.',
    abordagens: [
      { nome: 'Acolher', base: 'Voss: pergunta calibrada', mensagem: '[Nome], decidir junto é ótimo. Para eu te deixar as respostas na mão, o que você acha que vão te perguntar?' },
      { nome: 'Valor', base: 'Entrevista motivacional: devolver a decisão à pessoa', mensagem: '[Nome], a opinião de quem está com você importa, e a sua também. Você me contou que [a queixa] te incomoda: o que você gostaria de fazer?' },
      { nome: 'Firme', base: 'Plano se-então (Gollwitzer)', mensagem: '[Nome], combinado. Qual dia fica bom para eu te chamar e saber o que vocês conversaram?' },
    ],
    recomendada: 0,
    porque: 'Muitas vezes a insegurança é da própria pessoa. Perguntar o que o outro vai questionar mostra a dúvida real e deixa a pessoa preparada para a conversa em casa.',
    nao_diga: ['"A decisão é só sua" (soa como pouco caso com o outro)', '"Ele vai adorar o resultado" (promete resultado)', 'Insistir para decidir antes de conversar'],
    proximo_passo: 'Combine a data de retorno e crie a tarefa no Kommo.',
  },
  {
    id: 'depois', tema: 'Decisão', quem: 'Renata e Deise', titulo: 'Agora não, mês que vem', titulo_lista: 'Tratamento, só mês que vem', arvore: 'momento',
    falas: ['mes que vem', 'mês que vem', 'agora nao', 'agora não', 'quando receber', 'ano que vem', 'mais pra frente', 'outro momento'],
    conduta: 'Respeite o tempo da pessoa e saia da conversa com uma data marcada.',
    abordagens: [
      { nome: 'Acolher', base: 'Entrevista motivacional: afirmação', mensagem: '[Nome], tudo bem, o momento certo é o seu. Qual dia fica bom para eu te chamar de novo?' },
      { nome: 'Firme', base: 'Plano se-então (Gollwitzer)', mensagem: '[Nome], combinado. Já deixo anotado para te chamar quando você me disser. Qual dia fica melhor para você?' },
    ],
    recomendada: 0,
    porque: 'Respeitar o tempo da pessoa mantém a porta aberta, e a data combinada transforma o "depois" num compromisso.',
    nao_diga: ['"Depois pode não ter vaga" (se não for real)', '"Tá bom, qualquer coisa me chama"'],
    proximo_passo: 'Não marque como perdido antes do retorno combinado. Crie a tarefa com data no Kommo.',
  },
  {
    id: 'reserva', tema: 'Decisão', quem: 'Renata', titulo: 'Reservou e não pagou', arvore: 'lembrete', so_consulta: true,
    falas: ['reservei', 'nao paguei', 'não paguei', 'pix', 'comprovante'],
    conduta: 'Um lembrete gentil no mesmo dia. O horário só é reservado com o pagamento: confira no Faccia se ainda está livre e pergunte o que falta.',
    abordagens: [
      { nome: 'Acolher', base: 'Dixon e Toman: poupar esforço' },
      { nome: 'Firme', base: 'Cialdini: escassez, só se for real' },
    ],
    recomendada: 0,
    porque: 'Muitas vezes a pessoa só esqueceu ou travou no pagamento. Deixar o Pix pronto resolve sem cobrança.',
    nao_diga: ['"Sua vaga vai ser cancelada"', '"Tem outra paciente querendo" (se não for verdade)'],
    proximo_passo: 'Quando a pessoa pagar, mande "Parabéns pela decisão". Quem lança no Faccia é a Deise.',
  },
  {
    id: 'sem-interesse', tema: 'Decisão', quem: 'Renata e Deise', titulo: 'Não tenho interesse', arvore: 'recusa', so_consulta: true,
    falas: ['nao tenho interesse', 'não tenho interesse', 'nao quero mais', 'não quero mais', 'desisti', 'pode tirar'],
    conduta: 'Agradeça, respeite a decisão e deixe a porta aberta, sem perguntar o motivo de novo.',
    abordagens: [
      { nome: 'Acolher', base: 'Pergunta de escolha' },
      { nome: 'Saída honrosa', base: 'Porta aberta' },
    ],
    recomendada: 0,
    porque: 'O motivo ajuda a clínica a melhorar. Um "não" claro encerra a conversa com educação.',
    nao_diga: ['"Tem certeza?"', 'Insistir depois de um "não" claro'],
    proximo_passo: 'Registre no Kommo o motivo que a pessoa deu, com as palavras dela, e encerre.',
  },

  // ---------- Agenda e distância ----------
  {
    id: 'longe', tema: 'Agenda e distância', quem: 'Renata e Deise', titulo: 'Moro longe', arvore: 'longe',
    falas: ['longe', 'outra cidade', 'interior', 'distancia', 'distância', 'nao moro em salvador', 'não moro em salvador', 'viagem', 'estacionamento', 'onde fica'],
    conduta: 'A consulta é sempre presencial. Explique por que a Dra. Kamila precisa ver o rosto de perto e pergunte quando a pessoa costuma vir a Salvador. Não ofereça vídeo nem foto; um caso excepcional se leva à Dra. Kamila.',
    abordagens: [
      { nome: 'Valor', base: 'Dixon e Toman: poupar esforço', mensagem: '[Nome], muitas pessoas vêm de fora, e a gente combina a consulta com um dia em que você já venha a Salvador. Quando você costuma vir?' },
      { nome: 'Acolher', base: 'Entrevista motivacional: reflexão', mensagem: '[Nome], entendo que a viagem pesa. A consulta é presencial porque a Dra. Kamila precisa ver o seu rosto de perto para montar o plano com você, e dura 1h30. Quando você costuma vir a Salvador?' },
      { nome: 'Firme', base: 'Pergunta de escolha', mensagem: '[Nome], a clínica fica no Horto Florestal, na Rua Waldemar Falcão, 979, Edifício Horto Office. Qual horário fica melhor para você, [dia A] ou [dia B]?' },
    ],
    recomendada: 0,
    porque: 'Quem mora longe quer saber se vale a viagem. Entender por que a Dra. precisa ver o rosto de perto, e usar uma vinda que já ia acontecer, tira esse peso.',
    nao_diga: ['"É pertinho"', 'Prometer que vai sair tratada no mesmo dia (depende do plano da Dra.)', 'Oferecer consulta por vídeo ou avaliação por foto'],
    proximo_passo: 'Se a pessoa for de outra cidade, registre no Kommo quando a pessoa costuma vir.',
  },
  {
    id: 'tempo', tema: 'Agenda e distância', quem: 'Renata e Deise', titulo: 'Não tenho tempo', arvore: 'tempo',
    falas: ['sem tempo', 'nao tenho tempo', 'não tenho tempo', 'correria', 'corrido', 'trabalho muito', 'agenda cheia'],
    conduta: 'Mostre que é uma ida só e pergunte qual dia costuma ser mais tranquilo.',
    abordagens: [
      { nome: 'Acolher', base: 'Entrevista motivacional: reflexão', mensagem: '[Nome], a rotina não para, né? A consulta dura 1h30, e a gente escolhe um horário que caiba no seu dia. Qual dia da semana costuma ser mais tranquilo para você?' },
      { nome: 'Firme', base: 'Pergunta de escolha', mensagem: '[Nome], tenho [dia A] às [hora] ou [dia B] às [hora]. Qual dos dois encaixa melhor na sua semana?' },
    ],
    recomendada: 0,
    porque: 'A pessoa tem medo de perder um dia inteiro. Saber que é uma ida só e escolher o dia facilita o sim.',
    nao_diga: ['"É rapidinho" (a consulta tem 1h30)', '"Só tenho esse horário" (se não for verdade)'],
    proximo_passo: 'Ofereça só horários livres reais do Faccia. Quem mexe na agenda é a Renata, a Deise ou a Dra. Kamila.',
  },

  // ---------- Medo e resultado ----------
  {
    id: 'artificial', tema: 'Medo e resultado', quem: 'Renata e Deise', titulo: 'Medo de ficar artificial', arvore: 'artificial',
    falas: ['artificial', 'exagerad', 'de feita', 'natural', 'deformad', 'outra pessoa', 'outra coisa', 'virar'],
    conduta: 'Dê nome ao medo, pergunte o que a pessoa quer preservar e mande casos reais da mesma queixa.',
    conduta_ia: 'Dê nome ao medo e pergunte o que a pessoa quer preservar. Leve para a consulta, onde a Dra. avalia o rosto da pessoa.',
    abordagens: [
      { nome: 'Acolher', base: 'Voss: rotular o medo', mensagem: '[Nome], parece que o seu medo é deixar de se reconhecer no espelho. A Dra. trabalha com esse cuidado o tempo todo. O que você mais quer preservar no seu rosto?' },
      { nome: 'Valor', base: 'Cialdini: prova social com casos reais', mensagem: '[Nome], vou te mandar dois casos de pacientes com a mesma queixa que a sua, que autorizaram a imagem. Depois me conta: qual deles mais se parece com o que você imagina para você?' },
      { nome: 'Firme', base: 'Entrevista motivacional: autonomia', mensagem: '[Nome], na consulta a Dra. te mostra o que ela vê e o que propõe, e nada é feito sem você concordar. O que você gostaria de perguntar a ela primeiro?' },
    ],
    recomendada: 0,
    porque: 'É o maior medo de quem nunca fez. Dar nome a ele diminui a força do medo, e a pergunta mostra o que a pessoa quer proteger.',
    nao_diga: ['"Ninguém vai perceber"', '"Fica perfeito"', 'Qualquer promessa de resultado'],
    proximo_passo: 'Mande só casos de pacientes que autorizaram a imagem (CFO 196/2019 e LGPD).',
  },
  {
    id: 'dor', tema: 'Medo e resultado', quem: 'Renata e Deise', titulo: 'Dói? Tenho medo de agulha', arvore: 'dor',
    falas: ['doi', 'dói', 'agulha', 'medo de dor', 'anestesia'],
    conduta: 'Acolha o medo sem explicar técnica. Detalhes de anestesia são da Dra.',
    abordagens: [
      { nome: 'Acolher', base: 'Voss: rotular a emoção', mensagem: '[Nome], é uma dúvida muito comum, e o medo de agulha é real para muita gente. A Dra. explica tudo com calma antes e cuida do seu conforto. O que mais te preocupa?' },
      { nome: 'Valor', base: 'Entrevista motivacional: afirmação', mensagem: '[Nome], que bom que você perguntou antes, isso mostra cuidado com você. Na consulta a Dra. explica cada passo antes de começar. O que você gostaria de saber primeiro?' },
    ],
    recomendada: 0,
    porque: 'Quem tem medo precisa se sentir ouvida antes de receber informação.',
    fato_obrigatorio: 'A Dra. aplica anestesia, e a sensação é só a da aplicação dela; pode ficar roxo.',
    nao_diga: ['"Não dói nada"', '"É só uma picadinha"', 'Qualquer explicação técnica de anestesia'],
    proximo_passo: 'Registre o medo no Kommo para a Dra. saber antes da consulta.',
  },
  {
    id: 'roxo', tema: 'Medo e resultado', quem: 'Renata e Deise', titulo: 'Fica roxo? Posso trabalhar?', arvore: 'roxo',
    falas: ['roxo', 'hematoma', 'trabalhar no dia', 'evento', 'casamento', 'recuperacao', 'recuperação'],
    conduta: 'Não dê prazo de recuperação. Pergunte da rotina da pessoa para escolher bem a data da consulta.',
    abordagens: [
      { nome: 'Valor', base: 'SPIN: situação da pessoa', mensagem: '[Nome], cada caso é um, e a Dra. te explica na consulta o que esperar e como se organizar. Me conta da sua rotina: que compromissos você tem nas próximas semanas?' },
      { nome: 'Firme', base: 'Regra KF: dúvida clínica vai para a Dra.', mensagem: '[Nome], essa pergunta a Dra. responde com segurança, olhando o seu caso. Eu levo para ela e te retorno hoje. Qual o melhor horário para eu te chamar?' },
    ],
    recomendada: 0,
    porque: 'A pergunta sobre a rotina mostra o que a pessoa tem medo de perder e ajuda a escolher a data da consulta.',
    nao_diga: ['"Não fica roxo"', '"Dá para trabalhar normal no outro dia"', 'Qualquer prazo de recuperação'],
    proximo_passo: 'Se a pessoa citar uma data importante, como casamento ou viagem, registre no Kommo.',
  },
  {
    id: 'ja-fez', tema: 'Medo e resultado', quem: 'Renata e Deise', titulo: 'Já fiz e não gostei', arvore: 'jafez',
    falas: ['nao gostei', 'não gostei', 'ja fiz', 'já fiz', 'outro lugar', 'deu errado', 'ficou ruim', 'frustr'],
    conduta: 'Ouça a frustração antes de falar da clínica. Não comente o trabalho de outro profissional.',
    abordagens: [
      { nome: 'Acolher', base: 'HEARD: ouvir e mostrar empatia', mensagem: '[Nome], obrigada por me contar com sinceridade. Imagino a frustração de investir e não ver o que você esperava. O que você esperava ver no espelho e não aconteceu?' },
      { nome: 'Valor', base: 'SPIN: benefício dito pela pessoa', mensagem: '[Nome], é por isso que a Dra. começa sempre pela consulta, olhando o seu rosto com calma antes de qualquer decisão. O que você gostaria que fosse diferente desta vez?' },
    ],
    recomendada: 0,
    porque: 'A pessoa precisa sentir que a frustração foi ouvida antes de confiar de novo. A pergunta mostra o que a pessoa espera agora.',
    nao_diga: ['"Quem fez isso em você?"', 'Qualquer comentário sobre outro profissional', '"Aqui isso não acontece"'],
    proximo_passo: 'Registre no Kommo o que a pessoa contou, para a Dra. ler antes da consulta.',
  },

  // ---------- Comparação e confiança ----------
  {
    id: 'outra-clinica', tema: 'Comparação e confiança', quem: 'Renata e Deise', titulo: 'Outra clínica cobra menos', arvore: 'tmenos',
    falas: ['outra clinica', 'outra clínica', 'pesquisando', 'mais barato', 'outra profissional', 'outro profissional', 'me indicou', 'cobra menos', 'comparando'],
    conduta: 'Não fale do outro lugar. Pergunte o que é mais importante para a pessoa na escolha e mande relatos ligados a isso.',
    conduta_ia: 'Não fale do outro lugar. Pergunte o que é mais importante para a pessoa na escolha e leve a conversa para a consulta.',
    abordagens: [
      { nome: 'Acolher', base: 'Entrevista motivacional: afirmação', mensagem: '[Nome], que bom que você pesquisa antes, é o seu rosto. O que é mais importante para você na hora de escolher quem vai cuidar dele?' },
      { nome: 'Valor', base: 'Cialdini: prova social', mensagem: '[Nome], pesquisar ajuda a decidir com segurança. Vou te mandar o relato de pacientes com a mesma queixa que a sua. O que mais pesa na sua escolha?' },
      { nome: 'Firme', base: 'Regra KF', mensagem: '[Nome], cada profissional tem o seu jeito de trabalhar, e o plano da Dra. só fica claro depois que ela te avalia. O que você gostaria de saber sobre a forma como ela cuida das pacientes?' },
    ],
    recomendada: 0,
    porque: 'Sem o plano, a pessoa compara preços de coisas diferentes. Perguntar o critério da pessoa leva a conversa para o que a pessoa valoriza.',
    nao_diga: ['"Lá é mais barato porque é pior"', '"A Dra. é a melhor"', '"A gente cobre o preço deles"'],
    proximo_passo: 'Depois da resposta, mande um depoimento ou caso ligado ao critério que a pessoa disse.',
  },
  {
    id: 'credencial', tema: 'Comparação e confiança', quem: 'Renata', titulo: 'Ela é médica ou dentista?', arvore: 'credencial',
    falas: ['medica', 'médica', 'dentista', 'formou', 'formacao', 'formação', 'especialista', 'crm', 'cro'],
    conduta: 'Responda com a credencial real e apresente a Dra. por ela. Quem fala bem da Dra. é a equipe, nunca ela mesma.',
    abordagens: [
      { nome: 'Valor', base: 'Cialdini: autoridade dita por outra pessoa', mensagem: '[Nome], a Dra. Kamila é cirurgiã-dentista, com título de especialista em harmonização facial, e se dedica ao rejuvenescimento facial. O que você gostaria de saber sobre ela?' },
      { nome: 'Acolher', base: 'Cialdini: prova social', mensagem: '[Nome], é importante saber quem vai cuidar de você. Vou te mandar o que algumas pacientes contaram da experiência com ela. O que mais te importa saber antes de vir?' },
    ],
    recomendada: 0,
    porque: 'Credencial dita pela equipe convence mais do que a própria Dra. falando de si.',
    nao_diga: ['"Ela é a melhor de Salvador"', '"Você já segue nossa página?"', 'Inventar tempo de formação ou cursos'],
    proximo_passo: 'O texto oficial das credenciais ainda depende da aprovação da Dra. Kamila. Até lá, use só o que está acima.',
  },
  {
    id: 'foto', tema: 'Comparação e confiança', quem: 'Renata', titulo: 'Dá para avaliar por foto?', arvore: 'foto',
    falas: ['foto', 'sem consulta', 'por video', 'por vídeo', 'online', 'direto o procedimento'],
    conduta: 'A consulta é sempre presencial: a Dra. precisa ver o rosto de perto. Não sugira procedimento pela foto nem ofereça consulta por vídeo; um caso excepcional se leva à Dra. Kamila.',
    abordagens: [
      { nome: 'Firme', base: 'Regra KF', mensagem: '[Nome], a foto ajuda, mas a Dra. Kamila precisa ver o seu rosto de perto, em movimento, e conversar com você para montar o plano. Por isso a consulta é presencial. O que você gostaria de ver diferente?' },
      { nome: 'Valor', base: 'Dixon e Toman: mostrar o que a pessoa recebe', mensagem: '[Nome], na consulta a Dra. faz fotos e uma análise completa do rosto em 1h30, com coisas que uma foto de celular não mostra. Qual horário fica melhor, [dia A] ou [dia B]?' },
    ],
    recomendada: 0,
    porque: 'A pessoa quer pular uma etapa por pressa ou insegurança. A pergunta sobre o que deseja traz a conversa de volta para a pessoa.',
    nao_diga: ['"Pela foto parece que você precisa de..."', 'Sugerir procedimento sem consulta', 'Oferecer consulta por vídeo'],
    proximo_passo: 'Se a pessoa mandar foto, não comente. Guarde a queixa no Kommo para a Dra.',
  },

  // ---------- Pacientes da casa (Deise) ----------
  {
    id: 'plano', tema: 'Pacientes da casa', quem: 'Deise', titulo: 'O plano ficou pesado',
    falas: ['plano', 'etapa', 'pesado', 'fazer so uma parte', 'fazer só uma parte', 'orcamento da dra', 'orçamento da dra'],
    conduta: 'A pessoa já confia na Dra. Comece pela prioridade da pessoa e lembre que o plano pode ser feito por etapas. Valores e condições, quem conversa é a Dra. Kamila ou a Deise, na clínica.',
    abordagens: [
      { nome: 'Acolher', base: 'Entrevista motivacional: pergunta aberta', mensagem: '[Nome], obrigada por me falar com sinceridade. O que pesou mais para você no plano que a Dra. montou?' },
      { nome: 'Valor', base: 'SPIN: benefício dito pela pessoa', mensagem: '[Nome], o plano da Dra. pode ser feito por etapas. Do que vocês conversaram na consulta, o que você mais quer resolver primeiro?' },
      { nome: 'Firme', base: 'Dixon e Toman: poupar esforço', mensagem: '[Nome], o plano pode ser feito por etapas, e a Deise conversa com você aqui na clínica sobre como organizar. Qual parte você gostaria de começar?' },
    ],
    recomendada: 1,
    porque: 'A pessoa já gostou do plano. Começar pela prioridade da pessoa torna a decisão menor e mais fácil.',
    nao_diga: ['Um valor diferente do plano que a Dra. montou', '"Faço um desconto se fechar hoje"', 'Qualquer percentual ou parcela combinado por mensagem'],
    proximo_passo: 'Registre a prioridade da pessoa no Kommo e avise a Deise, que conversa com a pessoa na clínica.',
  },
  {
    id: 'pos', tema: 'Pacientes da casa', quem: 'Deise', titulo: 'Queixa no pós (inchaço, dor)',
    falas: ['inchad', 'inchaço', 'inchaco', 'dolorid', 'vermelh', 'caroço', 'caroco', 'sangr', 'depois do procedimento', 'reação', 'reacao'],
    conduta: 'Não oriente clinicamente. Acolha, avise a Dra. Angélica ou a Dra. Kamila e dê um prazo de retorno no mesmo dia. Quem recebeu a queixa cuida dela até resolver.',
    abordagens: [
      { nome: 'Acolher', base: 'HEARD e padrão Ritz-Carlton', mensagem: '[Nome], obrigada por me avisar. Já estou passando para a Dra. Angélica agora e te retorno ainda hoje com a orientação dela. Como você está se sentindo neste momento?' },
      { nome: 'Firme', base: 'Regra KF: sem orientação clínica', mensagem: '[Nome], quero que você tenha a orientação certa, então vou levar isso agora para a Dra. Angélica. Até as [hora] eu te dou um retorno. O que mais você está sentindo?' },
    ],
    recomendada: 0,
    porque: 'A pessoa precisa saber que alguém cuidou do caso e quando vai ter resposta. O prazo claro acalma mais do que qualquer explicação.',
    nao_diga: ['"É normal, vai passar"', '"Coloca gelo"', 'Qualquer remédio ou cuidado clínico'],
    proximo_passo: 'Avise a Dra. Angélica ou a Dra. Kamila agora e registre no Kommo. Se houver insatisfação, avise o Carlos na hora.',
  },
];
