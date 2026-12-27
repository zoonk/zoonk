import { type RubricsByBand } from "./rubric-bands";

export const LETTER_POINTS: RubricsByBand = {
  children: [
    {
      codes: ["EF02LP13", "EF03LP13", "EF04LP11", "EF15LP05", "W.3.4", "W.4.4", "W.5.4"],
      criterion: { en: "Who it’s for", es: "Para quién es", pt: "Para quem é" },
      description: {
        en: "It talks to the person who’ll read it, from the greeting to the goodbye.",
        es: "Le habla a quien la va a leer, desde el saludo hasta la despedida.",
        pt: "Fala com quem vai ler, da saudação à despedida.",
      },
      key: "reader",
      steps: [
        {
          en: "It talks to that person, and the greeting or the goodbye is missing.",
          es: "Le habla a esa persona, y falta el saludo o la despedida.",
          pt: "Fala com essa pessoa, e falta a saudação ou a despedida.",
        },
        {
          en: "It greets someone, and the rest could be for anyone.",
          es: "Saluda a alguien, y el resto podría ser para cualquiera.",
          pt: "Cumprimenta alguém, e o resto poderia ser para qualquer pessoa.",
        },
        {
          en: "It doesn’t show who it’s for yet.",
          es: "Todavía no se nota para quién es.",
          pt: "Ainda não mostra para quem é.",
        },
      ],
    },
    {
      codes: [
        "EF02LP13",
        "EF03LP13",
        "EF03LP20",
        "EF04LP11",
        "EF15LP05",
        "W.3.4",
        "W.4.4",
        "W.5.4",
      ],
      criterion: { en: "Why it’s written", es: "Para qué se escribe", pt: "Para que foi escrita" },
      description: {
        en: "It says why it’s written, and everything that person needs to know.",
        es: "Dice para qué se escribe y todo lo que esa persona necesita saber.",
        pt: "Diz para que foi escrita e tudo o que essa pessoa precisa saber.",
      },
      key: "purpose",
      steps: [
        {
          en: "It says why it’s written, and leaves out one thing that person needs to know.",
          es: "Dice para qué se escribe, y falta una cosa que esa persona necesita saber.",
          pt: "Diz para que foi escrita, e falta uma coisa que essa pessoa precisa saber.",
        },
        {
          en: "It tells a few things, and the reader has to guess why.",
          es: "Cuenta algunas cosas, y hay que adivinar para qué.",
          pt: "Conta algumas coisas, e é preciso adivinhar para quê.",
        },
        {
          en: "It doesn’t tell that person anything yet.",
          es: "Todavía no le cuenta nada a esa persona.",
          pt: "Ainda não conta nada para essa pessoa.",
        },
      ],
    },
  ],
  teens: [
    {
      codes: ["EM13LP01", "EM13LP15", "W.9-10.4", "W.11-12.4"],
      criterion: { en: "The reader", es: "Quien la lee", pt: "Quem lê" },
      description: {
        en: "The tone, the examples and what’s left unsaid are chosen for the one who’ll read it.",
        es: "El tono, los ejemplos y lo que se da por sabido están elegidos para quien la va a leer.",
        pt: "O tom, os exemplos e o que fica subentendido foram escolhidos para quem vai ler.",
      },
      key: "reader",
      steps: [
        {
          en: "The tone suits the reader, but an example or a detail is meant for someone else.",
          es: "El tono va con quien lee, pero un ejemplo o un detalle parece pensado para otra persona.",
          pt: "O tom combina com quem lê, mas um exemplo ou um detalhe parece pensado para outra pessoa.",
        },
        {
          en: "It’s polite and general, and could go to many people.",
          es: "Es cortés y general, y podría ser para mucha gente.",
          pt: "É educada e geral, e poderia ir para muita gente.",
        },
        {
          en: "It doesn’t take into account who’ll read it yet.",
          es: "Todavía no tiene en cuenta quién la va a leer.",
          pt: "Ainda não leva em conta quem vai ler.",
        },
      ],
    },
    {
      codes: ["EM13LP15", "EM13LP27", "W.9-10.4", "W.11-12.4"],
      criterion: { en: "The purpose", es: "El propósito", pt: "O objetivo" },
      description: {
        en: "Its purpose is clear, the reasons matter to that reader, and the end says what comes next.",
        es: "El propósito es claro, las razones le importan a quien lee, y el final dice qué sigue.",
        pt: "O objetivo é claro, os motivos importam para quem lê, e o fim diz o que vem depois.",
      },
      key: "purpose",
      steps: [
        {
          en: "Its purpose and its reasons are clear, but the end leaves open what comes next.",
          es: "El propósito y las razones son claros, pero el final no dice qué sigue.",
          pt: "O objetivo e os motivos são claros, mas o fim não diz o que vem depois.",
        },
        {
          en: "Its purpose is clear, with reasons that matter only to whoever wrote it.",
          es: "El propósito es claro, con razones que solo le importan a quien escribe.",
          pt: "O objetivo é claro, com motivos que só importam para quem escreve.",
        },
        {
          en: "The reader can’t tell what it’s for yet.",
          es: "Todavía no se sabe para qué es.",
          pt: "Ainda não dá para saber para que serve.",
        },
      ],
    },
  ],
  youngTeens: [
    {
      codes: ["EF67LP17", "EF69LP06", "W.6.4", "W.7.4", "W.8.4"],
      criterion: { en: "The reader", es: "Quien la lee", pt: "Quem lê" },
      description: {
        en: "The greeting, the tone and what’s explained all fit the person who’ll read it.",
        es: "El saludo, el tono y lo que se explica van con quien la va a leer.",
        pt: "A saudação, o tom e o que é explicado combinam com quem vai ler.",
      },
      key: "reader",
      steps: [
        {
          en: "The greeting and the tone fit, but something that person doesn’t know goes unexplained.",
          es: "El saludo y el tono van bien, pero queda sin explicar algo que esa persona no sabe.",
          pt: "A saudação e o tom combinam, mas falta explicar algo que essa pessoa não sabe.",
        },
        {
          en: "The tone changes on the way, or is meant for another kind of reader.",
          es: "El tono cambia en el camino, o es para otro tipo de lector.",
          pt: "O tom muda no caminho, ou é para outro tipo de leitor.",
        },
        {
          en: "It could be sent to anyone.",
          es: "Se le podría mandar a cualquiera.",
          pt: "Poderia ser mandada para qualquer pessoa.",
        },
      ],
    },
    {
      codes: ["EF67LP17", "EF69LP06", "EF69LP22", "W.6.4", "W.7.4", "W.8.4"],
      criterion: { en: "What it’s for", es: "Para qué es", pt: "Para que serve" },
      description: {
        en: "It says early what it’s for, and gives the reader all they need to answer.",
        es: "Dice pronto para qué es y da todo lo que hace falta para responder.",
        pt: "Diz logo para que serve e dá tudo o que é preciso para responder.",
      },
      key: "purpose",
      steps: [
        {
          en: "It says what it’s for, but one thing the reader needs to answer is missing.",
          es: "Dice para qué es, pero falta una cosa que se necesita para responder.",
          pt: "Diz para que serve, mas falta uma coisa que é preciso para responder.",
        },
        {
          en: "What it’s for comes late, or gets lost among other things.",
          es: "Tarda en decir para qué es, o eso se pierde entre otras cosas.",
          pt: "Demora a dizer para que serve, ou isso se perde no meio de outras coisas.",
        },
        {
          en: "It doesn’t say what it’s for yet.",
          es: "Todavía no dice para qué es.",
          pt: "Ainda não diz para que serve.",
        },
      ],
    },
  ],
};
