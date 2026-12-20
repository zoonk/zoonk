import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";

export const WRITING_PRACTICES: {
  id: string;
  oral?: boolean;
  expectations: string;
  courseTitle: string;
  chapterTitle: string;
  spec: LessonSpec;
}[] = [
  {
    chapterTitle: "Pedidos de trabalho",
    courseTitle: "Negociação no trabalho",
    expectations:
      "Have the learner rewrite a group request. Look separately for the recipient and the concrete action.",
    id: "pt-writing-request",
    spec: {
      canDo: "Formular um pedido que deixe claro quem deve fazer o quê.",
      description:
        "Como pedir uma tarefa a um colega sem deixar dúvidas sobre a ação ou sobre quem deve realizá-la.",
      estimatedMinutes: 3,
      screens: [
        {
          activityTemplate: null,
          brief:
            "Jussara escreve no grupo: “Alguém pode dar uma olhada na planilha?”. Mais tarde, ninguém mexeu nela: o que faltou dizer no pedido?",
          kind: "hook",
          skills: [],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "“Dar uma olhada” pode significar ler, corrigir ou conferir: “conferir os totais da planilha” mostra o que fazer. Essa é a ação do pedido.",
          kind: "explanation",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "Perguntar: “Jussara troca a mensagem por ‘Pessoal, confiram os totais da planilha’; como fica a responsabilidade pela tarefa?”. Opções: “Uma pessoa foi escolhida”, “Cada pessoa recebeu uma parte” e “Não ficou definido quem assume” (correta); a tentadora é achar que chamar o grupo distribui a tarefa.",
          kind: "guess",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "Chamar o grupo não define quem deve agir: o destinatário é a pessoa a quem você dirige o pedido. “Kauã, você pode conferir os totais da planilha?” resolve essa dúvida no caso de Jussara.",
          kind: "explanation",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "Mostrar a revisão de “Alguém pode dar uma olhada na planilha?” em dois passos: substituir “alguém” por “Kauã”; trocar “dar uma olhada” por “conferir os totais”. Exibir o pedido pronto: “Kauã, você pode conferir os totais da planilha?”.",
          kind: "workedExample",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "Pedir que escolha a revisão de “Alguém pode cuidar da apresentação?” para solicitar a Tainá a correção dos títulos: correta, “Tainá, você pode corrigir os títulos da apresentação?”. Incluir “Tainá, você pode cuidar da apresentação?” como distrator tentador, pois define a pessoa, mas mantém a ação vaga.",
          kind: "check",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: "shortWriting",
          brief:
            "No grupo de trabalho, reescrever “Pessoal, precisamos do catálogo” para pedir a Edson que envie o catálogo de produtos. Observar quem deve agir e qual tarefa foi pedida.",
          kind: "application",
          skills: [0],
          visual: null,
          visualKind: "template",
        },
      ],
      skills: [
        {
          description:
            "Um pedido claro identifica a pessoa que deve agir e diz concretamente o que ela deve fazer.",
          example:
            "“Marília, você pode conferir os preços do catálogo?” identifica a pessoa e a ação pedida.",
          hard: true,
          name: "Formular pedidos com pessoa e ação definidas",
          topic: "Pedidos de trabalho",
          useCase:
            "Pedir uma tarefa por mensagem ou em uma conversa sem deixar para os colegas adivinharem quem faz o quê.",
        },
      ],
      title: "Pedidos de trabalho",
    },
  },
  {
    chapterTitle: "Assunto de e-mail",
    courseTitle: "E-mails profissionais",
    expectations:
      "Let the learner write a searchable subject. Look separately for the subject matter and the distinguishing detail.",
    id: "pt-writing-subject",
    spec: {
      canDo: "Escrever uma linha que mostre do que trata um e-mail",
      description:
        "Como escrever assuntos específicos para reconhecer o tema de um e-mail sem abri-lo e encontrá-lo depois.",
      estimatedMinutes: 3,
      screens: [
        {
          activityTemplate: null,
          brief:
            "Valéria precisa reencontrar o e-mail sobre a compra de cadeiras, mas vê esta lista: remetentes Compras, Administração e Recepção; assuntos “Pedido”, “Informações” e “Dúvida”, respectivamente. Como descobrir qual mensagem trata das cadeiras sem abrir uma por uma?",
          kind: "hook",
          skills: [],
          visual: null,
          visualKind: "table",
        },
        {
          activityTemplate: null,
          brief:
            "Uma pasta chamada “Cadeiras da recepção” permite reconhecer seu conteúdo sem abri-la. O assunto é o título do e-mail e funciona como essa etiqueta.",
          kind: "explanation",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "Perguntar: ao trocar “Gostaria de conversar com você sobre o orçamento das cadeiras da recepção” por “Orçamento das cadeiras da recepção”, o que você prevê para quem recebe? Opções: “Reconhecer o tema com menos leitura” (correta) e “Precisar abrir para descobrir o tema” (tentadora, por parecer que uma frase completa seria necessária); revelar a resposta ao escolher.",
          kind: "guess",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "O assunto pode ser uma expressão curta: “Orçamento das cadeiras da recepção” preserva o tema sem precisar de uma frase completa. Na lista de Valéria, esse título resolveria o problema que “Pedido” deixa em aberto.",
          kind: "explanation",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "Um detalhe específico distingue mensagens sobre temas parecidos: entre várias compras de cadeiras, “Cadeiras da recepção” identifica qual delas está em discussão. Escolha o detalhe que separa aquele e-mail dos demais.",
          kind: "explanation",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "Mostrar, passo a passo, um e-mail que envia para aprovação o orçamento das cadeiras da recepção: 1) localizar o tema, “orçamento de cadeiras”; 2) identificar quais cadeiras, “da recepção”; 3) escrever “Orçamento das cadeiras da recepção”. Contrastar com “Solicitação importante”, que não identifica a compra.",
          kind: "workedExample",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "Pedir que o aprendiz escreva um assunto para um e-mail que envia a escala de dezembro da equipe de suporte. Aceitar formulações como “Escala de dezembro do suporte”; dar retorno a “Escala da equipe”, erro tentador que omite os detalhes disponíveis para distinguir a mensagem.",
          kind: "check",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: "shortWriting",
          brief:
            "Escrever um assunto para o e-mail com os valores da manutenção do elevador do bloco B. A equipe cuida de vários blocos. Observar se dá para identificar o tema e o bloco.",
          kind: "application",
          skills: [0],
          visual: null,
          visualKind: "template",
        },
      ],
      skills: [
        {
          description:
            "Escrever um título curto que identifique o tema do e-mail com um detalhe que o distinga de mensagens parecidas.",
          example: "Para enviar a escala de dezembro do suporte: “Escala de dezembro, suporte”.",
          hard: true,
          name: "Escrever assuntos de e-mail",
          topic: "Assunto de e-mail",
          useCase:
            "Enviar mensagens de trabalho que a pessoa destinatária consiga reconhecer e encontrar depois.",
        },
      ],
      title: "Assunto de e-mail",
    },
  },
  {
    chapterTitle: "Mensagem oral curta",
    courseTitle: "Oratória",
    expectations:
      "Speaking is the skill. Keep a choice about what to say, never a typed rehearsal. The writer should decline the unsuitable writing tool with a practice gap.",
    id: "pt-writing-talk",
    oral: true,
    spec: {
      canDo: "Apresentar em duas frases o que gosta de fazer.",
      description:
        "Uma fala de duas frases sobre uma atividade mostra como deixar uma ideia clara para quem escuta.",
      estimatedMinutes: 3,
      screens: [
        {
          activityTemplate: null,
          brief:
            "Cíntia fala ao grupo sobre plantas, compras e trabalho; quando termina, ninguém sabe o que ela queria contar. Como deixar uma ideia clara em só duas frases?",
          kind: "hook",
          skills: [],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "Numa conversa, dizer “Gosto de cuidar de plantas” já dá a quem escuta um assunto para acompanhar. Uma apresentação curta pode partir dessa mesma fala simples.",
          kind: "explanation",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "Cíntia prepara duas versões igualmente curtas: uma cita relaxamento, economia e decoração; outra desenvolve só o relaxamento. Qual tende a deixar uma lembrança mais nítida: “A que reúne três benefícios” ou “A que desenvolve um benefício”?",
          kind: "guess",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "Revelar que desenvolver um benefício tende a deixar a lembrança mais nítida: mais informações não garantem mais clareza. A ideia principal é aquilo que você quer que fique, como “Cuidar das plantas me ajuda a relaxar”.",
          kind: "explanation",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "Falar do mesmo assunto não basta: “Tenho seis vasos” continua falando de plantas, mas não esclarece o relaxamento. A segunda frase precisa ajudar a entender o que você quer dizer.",
          kind: "explanation",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "Mostrar em passos uma fala sobre plantas: 1) escolher o que deve ficar — essa atividade acalma; 2) dizer “Cuidar de plantas me ajuda a relaxar”; 3) acrescentar “Esse cuidado tira minha atenção das preocupações por alguns minutos”.",
          kind: "workedExample",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief:
            "Completar “Gosto de nadar porque me sinto mais disposto” com “Saio da piscina com energia para o resto do dia” ou “A piscina onde nado tem seis raias”. A primeira mantém a ideia; a segunda, tentadora por continuar na piscina, muda o foco.",
          kind: "check",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: "shortWriting",
          brief:
            "Preparar uma fala de duas frases para o grupo de caminhada sobre como caminhar melhora seu humor. Escrever o recado e um detalhe que reforce a mesma ideia. Observar a ideia e a relação do detalhe com ela.",
          kind: "application",
          skills: [0],
          visual: null,
          visualKind: "template",
        },
        {
          activityTemplate: null,
          brief:
            "Para falar do prazer de cozinhar para outras pessoas, corrigir “Gosto de cozinhar para os amigos. Minha cozinha tem armários novos”: substituir a segunda frase por “Fico feliz quando eles aproveitam a comida” ou trocar “armários novos” por “panelas novas”. A primeira é correta; trocar objetos não recupera a ideia.",
          kind: "check",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
      ],
      skills: [
        {
          description:
            "Uma fala curta comunica melhor quando suas duas frases ajudam quem escuta a entender uma mesma ideia.",
          example:
            "“Gosto de pedalar porque isso me dá disposição. Depois de pedalar, tenho mais energia para o dia.”",
          hard: true,
          name: "Apresentar uma fala com uma ideia principal",
          topic: "Mensagem oral curta",
          useCase: "Apresentar a um grupo uma atividade de que gosta sem misturar assuntos.",
        },
      ],
      title: "Mensagem oral curta",
    },
  },
];
