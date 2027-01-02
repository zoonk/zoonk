import { type RubricsByBand } from "./rubric-bands";

export const REPORT_POINTS: RubricsByBand = {
  children: [
    {
      codes: ["EF03LP25", "EF04LP21", "EF05LP24", "EF02LP22", "W.2.2", "W.3.2", "W.4.2", "W.5.2"],
      criterion: { en: "The facts", es: "Los datos", pt: "Os fatos" },
      description: {
        en: "It says what it’s about and gives true facts or what was seen.",
        es: "Dice de qué trata y da datos ciertos o lo que se observó.",
        pt: "Diz do que trata e dá fatos verdadeiros ou o que foi observado.",
      },
      key: "facts",
      steps: [
        {
          en: "It says what it’s about and gives facts, with one missing or mixed up.",
          es: "Dice de qué trata y da datos, pero falta uno o está confundido.",
          pt: "Diz do que trata e dá fatos, mas falta um ou ele está trocado.",
        },
        {
          en: "It gives a fact or two, and the reader has to guess what it’s about.",
          es: "Da uno o dos datos, y hay que adivinar de qué trata.",
          pt: "Dá um ou dois fatos, e é preciso adivinhar do que trata.",
        },
        { en: "It gives no facts yet.", es: "Todavía no da datos.", pt: "Ainda não dá fatos." },
      ],
    },
    {
      codes: ["EF03LP25", "EF04LP21", "EF05LP24", "W.2.2", "W.3.2", "W.4.2", "W.5.2"],
      criterion: { en: "The why", es: "El porqué", pt: "O porquê" },
      description: {
        en: "It explains the facts, so someone who wasn’t there would understand.",
        es: "Explica los datos, para que lo entienda alguien que no estuvo ahí.",
        pt: "Explica os fatos, para quem não estava lá entender.",
      },
      key: "why",
      steps: [
        {
          en: "It explains most of the facts, and leaves one for the reader to work out.",
          es: "Explica casi todos los datos, y deja uno para que lo deduzca quien lee.",
          pt: "Explica quase todos os fatos, e deixa um para quem lê descobrir.",
        },
        {
          en: "It explains one fact and only lists the others.",
          es: "Explica un dato y solo enumera los demás.",
          pt: "Explica um fato e só lista os outros.",
        },
        {
          en: "It lists what happened and explains none of it yet.",
          es: "Enumera lo que pasó y todavía no explica nada.",
          pt: "Lista o que aconteceu e ainda não explica nada.",
        },
      ],
    },
  ],
  teens: [
    {
      codes: ["EM13LP34", "W.9-10.2", "W.11-12.2"],
      criterion: { en: "The facts", es: "Los datos", pt: "Os dados" },
      description: {
        en: "It picks the facts that matter most, exact and with where they come from.",
        es: "Elige los datos más importantes, exactos y con su fuente.",
        pt: "Escolhe os dados que mais importam, exatos e com a fonte.",
      },
      key: "facts",
      steps: [
        {
          en: "It picks exact facts that matter, but not where all of them come from.",
          es: "Elige datos exactos e importantes, pero no da la fuente de todos.",
          pt: "Escolhe dados exatos e importantes, mas não dá a fonte de todos.",
        },
        {
          en: "Some facts are exact, and others are vague or beside the point.",
          es: "Algunos datos son exactos, y otros son vagos o no vienen al caso.",
          pt: "Alguns dados são exatos, e outros são vagos ou fogem do assunto.",
        },
        {
          en: "It says things in general, with no facts yet.",
          es: "Habla en general, todavía sin datos.",
          pt: "Fala de modo geral, ainda sem dados.",
        },
      ],
    },
    {
      codes: ["EM13LP34", "W.9-10.2", "W.11-12.2"],
      criterion: { en: "The explanation", es: "La explicación", pt: "A explicação" },
      description: {
        en: "It shows how the facts lead to the conclusion, and what they can’t tell.",
        es: "Muestra cómo los datos llevan a la conclusión y qué no alcanzan a decir.",
        pt: "Mostra como os dados levam à conclusão e o que eles não conseguem dizer.",
      },
      key: "why",
      steps: [
        {
          en: "It shows how the facts lead to the conclusion, but not what they can’t tell.",
          es: "Muestra cómo los datos llevan a la conclusión, pero no qué no alcanzan a decir.",
          pt: "Mostra como os dados levam à conclusão, mas não o que eles não conseguem dizer.",
        },
        {
          en: "It has facts and a conclusion, with a gap between them.",
          es: "Tiene datos y una conclusión, con un salto entre ellos.",
          pt: "Tem dados e uma conclusão, com um salto entre eles.",
        },
        {
          en: "It has no conclusion yet, or one with no facts behind it.",
          es: "Todavía no tiene conclusión, o tiene una sin datos.",
          pt: "Ainda não tem conclusão, ou tem uma sem dados.",
        },
      ],
    },
  ],
  youngTeens: [
    {
      codes: ["EF69LP36", "W.6.2", "W.7.2", "W.8.2"],
      criterion: { en: "The facts", es: "Los datos", pt: "Os fatos" },
      description: {
        en: "It gives exact facts or numbers for everything it compares.",
        es: "Da datos o números exactos de todo lo que compara.",
        pt: "Dá fatos ou números exatos de tudo o que compara.",
      },
      key: "facts",
      steps: [
        {
          en: "It gives exact facts or numbers for all but one thing it compares.",
          es: "Da datos o números exactos de todo lo que compara, menos de una cosa.",
          pt: "Dá fatos ou números exatos de tudo o que compara, menos de uma coisa.",
        },
        {
          en: "It compares, mostly with words such as “bigger” or “a lot”.",
          es: "Compara, casi siempre con palabras como “más grande” o “mucho”.",
          pt: "Compara, quase sempre com palavras como “maior” ou “muito”.",
        },
        {
          en: "It says what happened and compares nothing yet.",
          es: "Dice lo que pasó y todavía no compara nada.",
          pt: "Diz o que aconteceu e ainda não compara nada.",
        },
      ],
    },
    {
      codes: ["EF69LP36", "W.6.2", "W.7.2", "W.8.2"],
      criterion: { en: "The why", es: "El porqué", pt: "O porquê" },
      description: {
        en: "It explains what the facts mean, and claims no more than they show.",
        es: "Explica qué significan los datos y no afirma más de lo que muestran.",
        pt: "Explica o que os fatos significam e não afirma mais do que eles mostram.",
      },
      key: "why",
      steps: [
        {
          en: "It explains what the facts mean, but one claim goes further than they show.",
          es: "Explica qué significan los datos, pero una afirmación va más allá de ellos.",
          pt: "Explica o que os fatos significam, mas uma afirmação vai além deles.",
        },
        {
          en: "It gives an explanation that doesn’t come from the facts.",
          es: "Da una explicación que no sale de los datos.",
          pt: "Dá uma explicação que não vem dos fatos.",
        },
        {
          en: "It doesn’t explain the facts yet.",
          es: "Todavía no explica los datos.",
          pt: "Ainda não explica os fatos.",
        },
      ],
    },
  ],
};
