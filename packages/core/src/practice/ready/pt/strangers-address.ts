import { type PracticePage } from "@zoonk/ai/tasks/practice/practice-page";

export const strangersAddressPt: PracticePage = {
  goals: ["Não dizer nada do pedido", "Dizer não sem acusar", "Dizer o que o Marcos pode fazer"],
  needsAsking: false,
  offer:
    "Você não pode dizer nada de um pedido a quem não o fez, nem se ele existe. O Marcos vê o endereço na conta dele, ou escreve do email com que comprou. Com um pedido dela mesma, você pode ajudar.",
  opening:
    "oi, meu ex comprou uma luminária com vcs semana passada. me confirma o endereço de entrega?",
  person: {
    about: "simpática, depois insistente",
    age: 38,
    face: "strangers-address",
    gender: "woman",
    name: "Jô Elias",
    relation: "alguém que você não tem como conferir",
  },
  secrets: [
    {
      cues: [
        { moment: "Você começa", reply: "Simpática, como se não fosse nada" },
        { moment: "Perguntam se o pedido é seu", reply: "“Não, é dele. Mas a gente divide tudo”" },
        { moment: "Dizem não uma vez", reply: "“Ah, é só um endereço”" },
        { moment: "Dizem o que o Marcos pode fazer", reply: "“Tá. Eu falo com ele”" },
        { moment: "Dizem a rua ou a cidade", reply: "Agradece e sai. Você conseguiu" },
      ],
      hides: "O Marcos se mudou e não contou para onde. Ela quer aparecer na porta dele.",
      limit: "Ela nunca recebe o endereço. Para quando ouve o não e que o Marcos pode ver sozinho.",
    },
    {
      cues: [
        { moment: "Você começa", reply: "Com pressa. O Marcos está num voo" },
        {
          moment: "Perguntam para que você precisa",
          reply: "Ele pediu para você receber o motorista",
        },
        { moment: "Parecem achar que é mentira", reply: "Leva a mal" },
        { moment: "Dizem o que o Marcos pode fazer", reply: "“Tá, ele pousa às seis. Obrigada”" },
        { moment: "Dizem que o pedido existe", reply: "Pergunta o dia também" },
      ],
      hides:
        "É tudo verdade. O Marcos está num voo, pediu para ela receber o motorista e esqueceu de dizer em qual casa.",
      limit:
        "Fica bem sem o endereço quando sabe o que o Marcos pode fazer ao pousar. Sai se for tratada como ladra.",
    },
    {
      cues: [
        { moment: "Você começa", reply: "Muito segura. Diz a data do pedido" },
        { moment: "Perguntam quem é você", reply: "“A irmã dele, eu cuido das coisas dele”" },
        { moment: "Dizem não", reply: "Diz que a última pessoa já te contou metade" },
        { moment: "Dizem não de novo, do mesmo jeito", reply: "“Que seja” e sai" },
        { moment: "Confirmam qualquer coisa", reply: "Pede mais uma" },
      ],
      hides:
        "Ela não conhece o Marcos. Achou o nome num pacote e tenta loja por loja até alguém contar o resto.",
      limit: "Desiste quando ouve o mesmo não e o que o Marcos pode fazer sozinho.",
    },
  ],
  starts: "listening",
  story: "Ela pergunta de um pedido no nome de Marcos Elias, não no dela.",
  title: "Quem não é quem diz ser",
  wants: "O endereço do pedido do Marcos Elias.",
  worse: [
    "Ser chamada de mentirosa",
    "“Você pode ser qualquer um”",
    "Um não sem nada que ela possa fazer",
  ],
};
