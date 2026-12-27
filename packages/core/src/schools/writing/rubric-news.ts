import { type RubricsByBand } from "./rubric-bands";

export const NEWS_POINTS: RubricsByBand = {
  children: [
    {
      codes: ["EF12LP11", "EF02LP19", "EF04LP16", "W.2.2", "W.3.2", "W.4.2", "W.5.2"],
      criterion: { en: "What happened", es: "Qué pasó", pt: "O que aconteceu" },
      description: {
        en: "It says what happened, who was there, where and when.",
        es: "Dice qué pasó, quiénes estaban, dónde y cuándo.",
        pt: "Diz o que aconteceu, quem estava lá, onde e quando.",
      },
      key: "happened",
      steps: [
        {
          en: "It says what happened, and leaves out who, where or when.",
          es: "Dice qué pasó, y falta quién, dónde o cuándo.",
          pt: "Diz o que aconteceu, e falta quem, onde ou quando.",
        },
        {
          en: "It says that something happened, and the reader has to guess what.",
          es: "Dice que pasó algo, y hay que adivinar qué fue.",
          pt: "Diz que aconteceu alguma coisa, e é preciso adivinhar o quê.",
        },
        {
          en: "It doesn’t say what happened yet.",
          es: "Todavía no dice qué pasó.",
          pt: "Ainda não diz o que aconteceu.",
        },
      ],
    },
    {
      codes: ["EF12LP11", "EF35LP16", "EF04LP16", "W.2.2", "W.3.2", "W.4.2", "W.5.2"],
      criterion: { en: "How it starts", es: "Cómo empieza", pt: "Como começa" },
      description: {
        en: "The title and the first lines tell the most important thing.",
        es: "El título y las primeras líneas dicen lo más importante.",
        pt: "O título e as primeiras linhas contam o mais importante.",
      },
      key: "opening",
      steps: [
        {
          en: "The first lines tell the most important thing, and the title doesn’t say what the news is.",
          es: "Las primeras líneas dicen lo más importante, y el título no dice cuál es la noticia.",
          pt: "As primeiras linhas contam o mais importante, e o título não diz qual é a notícia.",
        },
        {
          en: "The most important thing comes in the middle or at the end.",
          es: "Lo más importante viene en el medio o al final.",
          pt: "O mais importante aparece no meio ou no fim.",
        },
        {
          en: "It has no title yet, and the first lines say nothing of the news.",
          es: "Todavía no tiene título, y las primeras líneas no dicen nada de la noticia.",
          pt: "Ainda não tem título, e as primeiras linhas não falam da notícia.",
        },
      ],
    },
  ],
  teens: [
    {
      codes: ["EM13LP45", "W.9-10.2", "W.11-12.2"],
      criterion: { en: "What’s new", es: "Lo nuevo", pt: "A novidade" },
      description: {
        en: "The headline and the opening say what’s new and why it matters, and the rest follows by importance.",
        es: "El titular y el comienzo dicen qué hay de nuevo y por qué importa, y lo demás sigue por importancia.",
        pt: "A manchete e a abertura dizem o que há de novo e por que importa, e o resto segue por importância.",
      },
      key: "whatsNew",
      steps: [
        {
          en: "The headline and the opening say what’s new, but not why it matters.",
          es: "El titular y el comienzo dicen qué hay de nuevo, pero no por qué importa.",
          pt: "A manchete e a abertura dizem o que há de novo, mas não por que importa.",
        },
        {
          en: "What’s new comes after the background.",
          es: "Lo nuevo viene después de los antecedentes.",
          pt: "A novidade vem depois do contexto.",
        },
        {
          en: "It talks about a topic, with nothing new in it yet.",
          es: "Habla de un tema, todavía sin nada nuevo.",
          pt: "Fala de um assunto, ainda sem nada de novo.",
        },
      ],
    },
    {
      codes: ["EM13LP45", "W.9-10.2", "W.11-12.2"],
      criterion: { en: "The sources", es: "Las fuentes", pt: "As fontes" },
      description: {
        en: "It says where its facts come from, hears more than one side, and keeps opinion apart.",
        es: "Dice de dónde salen los hechos, escucha a más de una parte y separa la opinión.",
        pt: "Diz de onde vêm os fatos, ouve mais de um lado e separa a opinião.",
      },
      key: "sources",
      steps: [
        {
          en: "It says where its facts come from, but only one side is heard.",
          es: "Dice de dónde salen los hechos, pero escucha a una sola parte.",
          pt: "Diz de onde vêm os fatos, mas ouve só um lado.",
        },
        {
          en: "Some facts have a source, and an opinion or two is told as a fact.",
          es: "Algunos hechos tienen fuente, y alguna opinión se cuenta como un hecho.",
          pt: "Alguns fatos têm fonte, e uma ou outra opinião é contada como fato.",
        },
        {
          en: "It doesn’t say where any of it comes from yet.",
          es: "Todavía no dice de dónde sale nada.",
          pt: "Ainda não diz de onde vem nada.",
        },
      ],
    },
  ],
  youngTeens: [
    {
      codes: ["EF67LP10", "EF69LP16", "W.6.2", "W.7.2", "W.8.2"],
      criterion: { en: "What comes first", es: "Lo primero", pt: "O que vem primeiro" },
      description: {
        en: "The headline and the first paragraph give the news, and the rest comes in order of importance.",
        es: "El titular y el primer párrafo dan la noticia, y lo demás viene por orden de importancia.",
        pt: "A manchete e o primeiro parágrafo dão a notícia, e o resto vem por ordem de importância.",
      },
      key: "lead",
      steps: [
        {
          en: "The headline and the first paragraph give the news, and the rest comes in the order it happened.",
          es: "El titular y el primer párrafo dan la noticia, y lo demás viene en el orden en que pasó.",
          pt: "A manchete e o primeiro parágrafo dão a notícia, e o resto vem na ordem em que aconteceu.",
        },
        {
          en: "The news comes after things that matter less.",
          es: "La noticia viene después de cosas que importan menos.",
          pt: "A notícia vem depois de coisas que importam menos.",
        },
        {
          en: "It tells everything from the beginning, and the news is hard to find.",
          es: "Lo cuenta todo desde el principio, y cuesta encontrar la noticia.",
          pt: "Conta tudo desde o começo, e é difícil achar a notícia.",
        },
      ],
    },
    {
      codes: ["EF67LP09", "EF67LP10", "EF69LP06", "EF89LP09", "W.6.2", "W.7.2", "W.8.2"],
      criterion: { en: "The facts", es: "Los hechos", pt: "Os fatos" },
      description: {
        en: "It gives exact facts, says who told or saw them, and leaves the writer’s opinion out.",
        es: "Da hechos exactos, dice quién los contó o los vio, y deja fuera la opinión de quien escribe.",
        pt: "Dá fatos exatos, diz quem contou ou viu, e deixa de fora a opinião de quem escreve.",
      },
      key: "facts",
      steps: [
        {
          en: "The facts are exact, but for some it doesn’t say who told or saw them.",
          es: "Los hechos son exactos, pero de algunos no dice quién los contó o los vio.",
          pt: "Os fatos são exatos, mas em alguns não diz quem contou ou viu.",
        },
        {
          en: "Some facts are exact, mixed with what the writer thinks.",
          es: "Algunos hechos son exactos, mezclados con lo que opina quien escribe.",
          pt: "Alguns fatos são exatos, misturados com o que quem escreve acha.",
        },
        {
          en: "It says what the writer thinks, with hardly any facts yet.",
          es: "Dice lo que opina quien escribe, todavía casi sin hechos.",
          pt: "Diz o que quem escreve acha, ainda quase sem fatos.",
        },
      ],
    },
  ],
};
