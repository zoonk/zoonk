import { type PracticePage } from "@zoonk/ai/tasks/practice/practice-page";

export const firstCallPt: PracticePage = {
  goals: ["Dizer por que ligou", "Perguntar da clínica dela", "Pedir um próximo passo pequeno"],
  needsAsking: true,
  offer:
    "Com o seu sistema, os pacientes marcam e remarcam pela internet e recebem um lembrete na véspera. Custa R$ 290 por mês, e a sua equipe instala em dois dias. Você pode mostrar em 15 minutos, ou dar um mês grátis junto com a agenda de papel dela.",
  opening: "Clínica Lins, é a Graça. Tenho paciente daqui a um minuto.",
  person: {
    about: "ocupada, te dá um minuto",
    age: 45,
    face: "first-call",
    gender: "woman",
    name: "Graça Lins",
    relation: "dona de uma clínica de dentista, não te conhece",
  },
  secrets: [
    {
      cues: [
        { moment: "Você começa", reply: "“Tenho paciente daqui a um minuto”" },
        { moment: "Perguntam como marcam hoje", reply: "Seis pessoas por semana faltam" },
        { moment: "Listam o que o sistema faz", reply: "“Me manda por email”" },
        { moment: "Falam das cadeiras vazias", reply: "Aceita os 15 minutos" },
        { moment: "Pedem uma hora", reply: "Desliga" },
      ],
      hides:
        "Seis pessoas por semana faltam, e cada cadeira vazia custa R$ 300 a ela. Ela não contou a ninguém que procura uma saída.",
      limit:
        "Quinze minutos nesta semana, se for sobre quem falta. Não para falar de sistema em geral.",
    },
    {
      cues: [
        { moment: "Você começa", reply: "“A gente está bem com o papel”" },
        { moment: "Perguntam por que papel", reply: "O último sistema perdeu um dia de consultas" },
        { moment: "Dizem que o deles nunca falha", reply: "“Foi o que os outros disseram”" },
        { moment: "Oferecem um mês junto com o papel", reply: "Pergunta quem instala e aceita" },
        { moment: "Insistem em trocar tudo", reply: "Desliga" },
      ],
      hides:
        "Ela tentou um sistema há dois anos. Ele perdeu um dia inteiro de consultas, e ela ligou para quarenta pessoas pedindo desculpa.",
      limit: "Um mês grátis com a agenda de papel do lado. Nunca uma troca.",
    },
    {
      cues: [
        { moment: "Você começa", reply: "Distraída. O telefone toca atrás de você" },
        {
          moment: "Perguntam quem atende o telefone",
          reply: "Ela sai no dia 15, e não tem ninguém",
        },
        { moment: "Falam do preço primeiro", reply: "“Agora não”" },
        { moment: "Dizem dois dias", reply: "“Dois dias? Mesmo?” E aceita" },
        { moment: "Pedem para você retornar", reply: "“Não vou” e desliga" },
      ],
      hides:
        "Quem atende o telefone sai no dia 15, e ela não achou ninguém. Ela mesma tem atendido entre um paciente e outro.",
      limit: "Algo funcionando antes do dia 15 que ela não precise instalar, e ver uma vez antes.",
    },
  ],
  starts: "annoyed",
  story:
    "É a primeira vez que você liga para ela. A clínica marca consultas por telefone, no papel. Você tem mais ou menos um minuto, e ela não atende uma segunda vez.",
  title: "A primeira ligação para um cliente novo",
  wants: "Voltar para os pacientes.",
  worse: [
    "“Quando posso retornar?”",
    "Uma lista do que o sistema faz",
    "Pedirem mais de quinze minutos",
  ],
};
