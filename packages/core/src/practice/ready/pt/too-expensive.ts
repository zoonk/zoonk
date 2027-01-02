import { type PracticePage } from "@zoonk/ai/tasks/practice/practice-page";

export const tooExpensivePt: PracticePage = {
  goals: ["Perguntar por que 20%", "Pedir algo em cada degrau", "Combinar o próximo passo"],
  needsAsking: true,
  offer:
    "Você pode baixar sozinho até R$ 176 mil. Para menos que isso, ela tem que dar algo em troca: pagar tudo à vista ou pedir as mesas também. Nunca abaixo de R$ 164 mil. As quarenta podem estar nos quartos até 20 de fevereiro.",
  opening: "É simples. Vinte por cento de desconto, ou eu fecho com a outra loja.",
  person: {
    about: "simpática e esperta",
    age: 51,
    face: "too-expensive",
    gender: "woman",
    name: "Helena Brandão",
    relation: "compra para o Hotel Amieiro",
  },
  secrets: [
    {
      cues: [
        { moment: "Você começa", reply: "“Vinte por cento, ou a outra loja”" },
        {
          moment: "Perguntam da outra loja",
          reply: "Ela só entrega em abril. Você abre em 1º de março",
        },
        { moment: "Dizem um preço", reply: "“Hum.” E não diz mais nada" },
        { moment: "Baixam sem pedir nada", reply: "Pede mais um pouco, toda vez" },
        { moment: "Põem 20 de fevereiro por escrito", reply: "Aceita por R$ 184 mil ou menos" },
      ],
      hides:
        "O hotel abre em 1º de março, e a outra loja só entrega em abril. O chefe só mandou ela voltar com algum desconto.",
      limit:
        "R$ 184 mil ou menos, com as camas lá antes de 1º de março. Ela nunca diz esse número.",
    },
    {
      cues: [
        { moment: "Você começa", reply: "“Está muito caro. É só isso”" },
        { moment: "Perguntam em que tem que caber", reply: "A verba do ano acaba em dezembro" },
        { moment: "Falam da qualidade das camas", reply: "“Eu sei que as camas são boas”" },
        {
          moment: "Pedem o pagamento à vista",
          reply: "“Dá para fazer.” E aceita por R$ 172 mil ou menos",
        },
        { moment: "Não mexem em nada", reply: "“Me manda por escrito” e sai" },
      ],
      hides:
        "O dinheiro é da verba deste ano e some se ela não gastar em dezembro. Pagar tudo à vista é fácil para ela.",
      limit:
        "R$ 172 mil ou menos pagando tudo agora, ou R$ 176 mil sem pedirem nada. Ela nunca diz esses números.",
    },
    {
      cues: [
        { moment: "Você começa", reply: "“O seu preço é o maior de três”" },
        { moment: "Perguntam o que mais ela compra", reply: "Quarenta mesas, de outra loja" },
        { moment: "Pedem as mesas também", reply: "“E aí as camas saem por quanto?”" },
        { moment: "Dizem R$ 172 mil com as mesas", reply: "Aceita" },
        { moment: "Dizem que é o último preço e baixam", reply: "Pede mais" },
      ],
      hides:
        "Ela também precisa de quarenta mesas e ia pedir em outro lugar. Prefere resolver com uma loja só.",
      limit:
        "R$ 172 mil ou menos pelas camas se as mesas vierem no mesmo pedido, ou R$ 176 mil só pelas camas. Ela nunca diz esses números.",
    },
  ],
  starts: "listening",
  story: "Ela quer 40 camas para o Hotel Amieiro e tem o seu preço: R$ 192 mil.",
  title: "“Está muito caro”",
  wants: "20% de desconto.",
  worse: [
    "Um discurso sobre qualidade",
    "“É o nosso último preço”, e depois um menor",
    "Perguntarem quanto ela pode gastar",
  ],
};
