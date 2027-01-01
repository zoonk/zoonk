import { type PracticePage } from "@zoonk/ai/tasks/practice/practice-page";

export const hardFeedbackPt: PracticePage = {
  goals: ["Dizer o que aconteceu, com um exemplo", "Descobrir o motivo", "Combinar o que muda"],
  needsAsking: true,
  offer:
    "O de novembro atrasou seis dias, e o financeiro trabalhou no fim de semana para acertar os números. Você pode tirar trabalho dela, conseguir o que ela precisa de outra equipe, fazer junto uma vez ou mudar o dia. O financeiro precisa dele até o dia 8.",
  opening: "Oi. Você queria falar comigo?",
  person: {
    about: "cuidadosa, tem orgulho do que faz",
    age: 29,
    face: "hard-feedback",
    gender: "woman",
    name: "Lina Costa",
    relation: "há dois anos na sua equipe",
  },
  secrets: [
    {
      cues: [
        { moment: "Você começa", reply: "Educada. Você acha que sabe o que é" },
        { moment: "Dão um exemplo de verdade", reply: "“Eu sei. Está sendo muita coisa”" },
        {
          moment: "Perguntam o que está sendo muito",
          reply: "O Paulo te passou outro relatório em setembro",
        },
        { moment: "Dizem que não é nada demais", reply: "“Tá bom.” E nada vai mudar" },
        { moment: "Tiram o segundo de você", reply: "Combina o dia 8" },
      ],
      hides:
        "Desde setembro ela faz um segundo relatório para outro gerente, o Paulo. Ela achava que a chefia sabia.",
      limit:
        "O relatório até o dia 8, se o segundo for para outra pessoa. Se não tirarem nada dela, ela diz “tá bom” e não vai acontecer.",
    },
    {
      cues: [
        { moment: "Você começa", reply: "Um pouco na defensiva" },
        {
          moment: "Perguntam por que atrasa",
          reply: "Os números de vendas chegam dois dias depois",
        },
        { moment: "Dizem “você sempre”", reply: "Fica seca: “Anotado”" },
        { moment: "Oferecem falar com vendas", reply: "Combina um dia, e é de verdade" },
        { moment: "Te comparam com o Marcos", reply: "“Então pede ao Marcos” e sai" },
      ],
      hides:
        "Os números de vendas chegam tarde todo mês, e ela tem coberto para ninguém se complicar.",
      limit:
        "O relatório até o dia 8, quando a chefia disser que vai conseguir os números de vendas na hora.",
    },
    {
      cues: [
        { moment: "Você começa", reply: "Quieta. Você tem vergonha" },
        { moment: "Perguntam o que demora mais", reply: "Uma tabela. Você refaz três vezes" },
        { moment: "Pedem mais atenção", reply: "“Eu presto atenção”" },
        { moment: "Oferecem fazer junto uma vez", reply: "Combina um dia nesta semana" },
        { moment: "Só repetem que atrasou", reply: "“Eu ouvi” e sai" },
      ],
      hides:
        "Tem uma tabela que ela não sabe calcular. Refaz três vezes todo mês e teve vergonha de perguntar.",
      limit: "O relatório no dia, se alguém fizer essa tabela com ela uma vez.",
    },
  ],
  starts: "listening",
  story: "Ela é boa, e você gosta dela. O relatório do mês atrasou em outubro e em novembro.",
  title: "Um feedback difícil para quem você gosta",
  wants: "Saber se está encrencada.",
  worse: ["“Você sempre”", "Falarem da atitude dela", "Ser comparada com um colega"],
};
