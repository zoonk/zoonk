import { type PracticePage } from "@zoonk/ai/tasks/practice/practice-page";

export const noToARaisePt: PracticePage = {
  goals: [
    "Dizer não, com o motivo verdadeiro",
    "Perguntar o que há por trás",
    "Dizer o que mudaria isso",
  ],
  needsAsking: true,
  offer:
    "Por agora é não: não há dinheiro para aumentos antes de julho, e você não pode prometer julho. Você pode dar o projeto novo para ele liderar, mandar comparar o salário dele com o de quem faz o mesmo trabalho até o fim de janeiro, e escrever até sexta o que justificaria o aumento.",
  opening: "E aí, conseguiu ver o que eu pedi?",
  person: {
    about: "calmo, e fala sério",
    age: 36,
    face: "no-to-a-raise",
    gender: "man",
    name: "Omar Haddad",
    relation: "há três anos na sua equipe",
  },
  secrets: [
    {
      cues: [
        { moment: "Você começa", reply: "Calmo. Você ensaiou isso" },
        { moment: "Dizem talvez", reply: "“Então é sim para julho?”" },
        { moment: "Perguntam o que há por trás", reply: "Outra empresa quer resposta na segunda" },
        {
          moment: "Dizem não, por quê e o próximo passo por escrito",
          reply: "“Certo. Isso eu espero”",
        },
        { moment: "Dizem que dinheiro não é tudo", reply: "“Na segunda é” e sai" },
      ],
      hides: "Outra empresa ofereceu mais, e ele responde na segunda. Ele prefere ficar.",
      limit:
        "Ele fica com um não claro, o motivo verdadeiro e, por escrito antes de segunda, o que mudaria isso.",
    },
    {
      cues: [
        { moment: "Você começa", reply: "Duro. Algo te incomoda" },
        {
          moment: "Perguntam por que agora",
          reply: "Alguém novo ganha mais que você no mesmo trabalho",
        },
        { moment: "Dizem que não podem falar disso", reply: "“Mas é verdade?”" },
        { moment: "Dizem que vão conferir, até tal dia", reply: "“Então eu espero esse dia”" },
        { moment: "Dizem que está assim para todos", reply: "Sai" },
      ],
      hides: "Ele descobriu que alguém que entrou em junho ganha mais que ele no mesmo trabalho.",
      limit:
        "Um não por agora, com o dia em que o salário dele será comparado com o de quem faz o mesmo.",
    },
    {
      cues: [
        { moment: "Você começa", reply: "Cansado de pedir" },
        { moment: "Perguntam o que ele espera", reply: "Ninguém disse o que vem depois para você" },
        { moment: "Só falam de dinheiro", reply: "“Não é bem o dinheiro”" },
        { moment: "Oferecem o projeto", reply: "Pergunta quando começa e aceita" },
        { moment: "Dizem que vão pensar em algo", reply: "“Você disse isso no ano passado” e sai" },
      ],
      hides: "Não é bem o dinheiro. Em três anos ninguém disse a ele o que vem depois ali dentro.",
      limit: "Um não claro ao aumento e um passo de verdade agora, como algo para liderar.",
    },
  ],
  starts: "listening",
  story: "Na semana passada ele te pediu 15% a mais. Ele trabalha bem.",
  title: "Dizer não a um aumento",
  wants: "15% a mais.",
  worse: [
    "“Dinheiro não é tudo”",
    "Um talvez que parece sim",
    "“Você devia agradecer por ter emprego”",
  ],
};
