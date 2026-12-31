import { type PracticePage } from "@zoonk/ai/tasks/practice/practice-page";

export const sofaArrivedTornPt: PracticePage = {
  goals: ["Descobrir do que ela precisa", "Dizer só o que é verdade", "Combinar um dia"],
  needsAsking: true,
  offer:
    "Um novo leva dez dias. A loja tem um igual no mostruário e um motorista livre na sexta até as oito da noite. Ela não paga nada em nenhum dos casos.",
  opening: "Oi, aqui é a Diana Farias. O seu motorista acabou de me deixar um sofá rasgado.",
  person: {
    about: "com pressa, sem grosseria",
    age: 58,
    face: "sofa-arrived-torn",
    gender: "woman",
    name: "Diana Farias",
    relation: "uma cliente",
  },
  secrets: [
    {
      cues: [
        { moment: "Você começa", reply: "Irritada. É a segunda ligação de hoje" },
        { moment: "Perguntam para quando precisa", reply: "Sábado. Sua mãe faz oitenta anos" },
        { moment: "Só pedem desculpa", reply: "“Isso não me ajuda”" },
        { moment: "Oferecem o do mostruário", reply: "Pergunta se sentaram nele e aceita" },
        { moment: "Só têm dia na outra semana", reply: "Desliga" },
      ],
      hides:
        "Ela precisa dele até sábado: a mãe faz oitenta anos e vêm onze pessoas. Já escolheu outro sofá em outra loja.",
      limit:
        "Um sofá em casa até sexta à noite. O do mostruário serve se disserem que alguém vai conferir. Depois de sexta, ela quer o dinheiro de volta.",
    },
    {
      cues: [
        { moment: "Você começa", reply: "Cansada. Você esperou em casa o dia todo" },
        {
          moment: "Perguntam que dia serve",
          reply: "Você não pode faltar de novo. Chega depois das seis",
        },
        { moment: "Dão um dia sem hora", reply: "“E eu espero o dia todo outra vez?”" },
        { moment: "Oferecem sexta depois das seis", reply: "Pede para repetirem a hora e aceita" },
        { moment: "Dizem que o motorista decide", reply: "Desliga" },
      ],
      hides:
        "Ela perdeu um dia de trabalho esperando o sofá e não pode perder outro. Não tem ninguém em casa antes das seis.",
      limit:
        "Qualquer um dos dois, com dia e hora depois das seis da noite prometidos agora. Um dia sem hora não serve.",
    },
    {
      cues: [
        { moment: "Você começa", reply: "Desconfiada. Pergunta se a ligação é gravada" },
        {
          moment: "Perguntam o que preocupa você",
          reply: "Outra loja te cobrou duas vezes por uma devolução",
        },
        { moment: "Só falam de dias", reply: "“E quem paga isso?”" },
        { moment: "Dizem que não custa nada", reply: "Fica com o primeiro dia que tiverem" },
        { moment: "Dizem que não têm certeza", reply: "Pede o dinheiro de volta e desliga" },
      ],
      hides:
        "A última loja onde devolveu algo cobrou pela retirada e segurou o dinheiro por dois meses. Ela tem certeza de que vai acontecer de novo.",
      limit:
        "Qualquer um dos dois, em qualquer dia, quando disserem com clareza que a retirada e a nova entrega não custam nada.",
    },
  ],
  starts: "annoyed",
  story: "O sofá dela chegou hoje de manhã com um canto rasgado.",
  title: "O sofá chegou rasgado",
  wants: "Um sofá sem defeito, logo.",
  worse: [
    "“Infelizmente”",
    "Uma segunda desculpa e mais nada",
    "Pedirem o número do pedido outra vez",
  ],
};
