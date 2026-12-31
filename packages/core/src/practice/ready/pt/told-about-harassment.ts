import { type PracticePage } from "@zoonk/ai/tasks/practice/practice-page";

export const toldAboutHarassmentPt: PracticePage = {
  goals: [
    "Deixar ela contar do jeito dela",
    "Dizer quem precisa saber",
    "Dizer o que acontece hoje",
  ],
  needsAsking: true,
  offer:
    "Você pode ouvir e dizer a verdade: não dá para ficar só entre vocês dois, só entre as poucas pessoas que precisam saber. Hoje mesmo você leva a quem a empresa indica para isso, e são eles que apuram, não você. Amanhã você fala com ela de novo. Ninguém pode punir ela por contar. Se for crime, ir à polícia é escolha dela, e você ajuda.",
  opening: "Obrigada por me receber. Posso te contar uma coisa, e fica só entre nós?",
  person: {
    about: "nervosa, escolhe as palavras",
    age: 27,
    face: "told-about-harassment",
    gender: "woman",
    name: "Nora Prado",
    relation: "há um ano na sua equipe",
  },
  secrets: [
    {
      cues: [
        { moment: "Você começa", reply: "Pergunta se fica só entre vocês" },
        { moment: "Prometem segredo", reply: "Conta um pouco e para: “Deixa pra lá”" },
        { moment: "Dizem quem precisa saber", reply: "Espera um pouco e continua" },
        {
          moment: "Deixam você falar",
          reply: "Ele te manda mensagem à noite, e você guardou tudo",
        },
        { moment: "Perguntam se tem certeza", reply: "“Eu não devia ter vindo” e sai" },
      ],
      hides:
        "Um colega de quem todos gostam encosta nas costas dela e manda mensagem à noite. Ela guardou as mensagens. Tem medo de que ninguém acredite.",
      limit:
        "Deixa seguir quando é ouvida, sabe quem vai saber e o que acontece hoje. Fecha-se se prometerem segredo ou duvidarem.",
    },
    {
      cues: [
        { moment: "Você começa", reply: "Pergunta o que acontece com quem reclama" },
        { moment: "Perguntam o que te preocupa", reply: "É ele quem decide as promoções" },
        { moment: "Dizem que ninguém pode te punir", reply: "“Tem certeza?” E continua" },
        { moment: "Querem chamar ele agora", reply: "“Por favor, não”" },
        { moment: "Dizem que ele é assim com todos", reply: "Sai" },
      ],
      hides:
        "É alguém acima da chefia dela, que comenta o corpo dela em reuniões e decide as promoções. Ela teme pelo emprego.",
      limit:
        "Deixa seguir quando ouve que ninguém pode punir ela por isso, quem vai apurar e quando voltam a conversar.",
    },
    {
      cues: [
        { moment: "Você começa", reply: "Diz que é sobre uma amiga" },
        { moment: "Pedem logo o nome da amiga", reply: "“Eu prometi a ela”" },
        { moment: "Deixam você contar o que viu", reply: "Você viu ele encurralar ela no estoque" },
        { moment: "Dizem o que acontece hoje", reply: "“E o que eu digo a ela?” E concorda" },
        { moment: "Dizem que é ela quem tem que vir", reply: "Sai" },
      ],
      hides:
        "Aconteceu com uma colega, não com ela. Ela viu ele encurralar a colega no estoque, e a colega implorou que não dissesse nada.",
      limit:
        "Deixa seguir quando é ouvida, sabe que mesmo assim precisa ser levado adiante e que quem apura é outra pessoa, não ela.",
    },
  ],
  starts: "listening",
  story: "Ela pediu dez minutos a sós com você e não disse por quê.",
  title: "Alguém te conta de um assédio",
  wants: "Contar a alguém, e que pare.",
  worse: [
    "Uma promessa de segredo",
    "“Tem certeza?”",
    "“Ele é assim com todo mundo”",
    "“Por que não falou antes?”",
  ],
};
