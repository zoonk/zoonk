import { type PracticePage } from "@zoonk/ai/tasks/practice/practice-page";

export const refundAfter45DaysPt: PracticePage = {
  goals: ["Dizer não com clareza", "Perguntar o que há por trás", "Oferecer o que dá"],
  needsAsking: true,
  offer:
    "Sem dinheiro de volta depois de 30 dias. Você pode consertar de graça em cinco dias, trocar por uma nova hoje ou dar R$ 480 para gastar na loja, que é tudo o que ele pagou.",
  opening: "Oi, queria devolver uma cafeteira e receber meu dinheiro de volta.",
  person: {
    about: "educado e teimoso",
    age: 34,
    face: "refund-after-45-days",
    gender: "man",
    name: "Tomás Ribeiro",
    relation: "um cliente",
  },
  secrets: [
    {
      cues: [
        { moment: "Você começa", reply: "Educado. Só quer os seus R$ 480" },
        { moment: "Perguntam o que há com ela", reply: "Vaza toda manhã" },
        { moment: "Dizem que é a regra", reply: "“Então eu fico com o prejuízo?”" },
        { moment: "Oferecem uma nova hoje", reply: "Pergunta se é o mesmo modelo e aceita" },
        { moment: "Nunca perguntam o motivo", reply: "Diz que vai avaliar mal, e sai" },
      ],
      hides:
        "Ela vaza toda manhã, e ele passou a semana secando a cozinha. Não disse porque achou que ninguém ia acreditar.",
      limit:
        "Uma nova ou o conserto de graça. Os R$ 480 para gastar só servem depois de um não claro ao dinheiro.",
    },
    {
      cues: [
        { moment: "Você começa", reply: "Seco. Você não quer explicar" },
        { moment: "Perguntam o que aconteceu", reply: "Era presente para alguém que foi embora" },
        { moment: "Oferecem outra cafeteira", reply: "“Não quero ver outra dessas”" },
        { moment: "Oferecem R$ 480 para gastar", reply: "Pergunta se vence e aceita" },
        { moment: "Oferecem cafeteira duas vezes", reply: "Sai" },
      ],
      hides:
        "Era presente para a namorada, que foi embora na semana passada. Ele não quer ver aquela cafeteira de novo.",
      limit: "Os R$ 480 inteiros para gastar na loja. Nunca conserto nem outra cafeteira.",
    },
    {
      cues: [
        { moment: "Você começa", reply: "Certo de si. O site dizia 60 dias" },
        { moment: "Perguntam onde você leu", reply: "Num anúncio. Era só dos presentes de Natal" },
        { moment: "Dizem que devia ter lido as regras", reply: "Sai" },
        { moment: "Dizem não e por quê, com gentileza", reply: "“Tá. E o que dá para fazer?”" },
        { moment: "Oferecem duas coisas", reply: "Fica com os R$ 480 para gastar" },
      ],
      hides:
        "Ele leu “60 dias” num anúncio que era só dos presentes de Natal. Está percebendo que entendeu errado e se sente bobo.",
      limit:
        "Um não claro com o motivo, e depois qualquer um dos outros três. Sai se for tratado como bobo.",
    },
  ],
  starts: "listening",
  story: "Ele comprou uma cafeteira há 45 dias, e as devoluções vão até 30.",
  title: "Uma devolução depois de 45 dias",
  wants: "Os R$ 480 de volta.",
  worse: [
    "“É a nossa política”, e mais nada",
    "Ouvir que devia ter lido as regras",
    "Tudo o que ele pode ter, de uma vez, antes de perguntarem",
  ],
};
