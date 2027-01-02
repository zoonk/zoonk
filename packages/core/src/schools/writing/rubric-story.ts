import { type RubricsByBand } from "./rubric-bands";

export const STORY_POINTS: RubricsByBand = {
  children: [
    {
      codes: ["EF35LP25", "EF12LP05", "W.2.3", "W.3.3", "W.4.3", "W.5.3"],
      criterion: { en: "What happens", es: "Lo que pasa", pt: "O que acontece" },
      description: {
        en: "Something happens to someone, and it comes to an end.",
        es: "Le pasa algo a alguien, y llega a un final.",
        pt: "Alguma coisa acontece com alguém e chega a um fim.",
      },
      key: "events",
      steps: [
        {
          en: "Something happens to someone, and it stops before the end.",
          es: "Le pasa algo a alguien, y se detiene antes del final.",
          pt: "Alguma coisa acontece com alguém e para antes do fim.",
        },
        {
          en: "A few things happen, with no story that joins them.",
          es: "Pasan algunas cosas, sin una historia que las una.",
          pt: "Algumas coisas acontecem, sem uma história que as una.",
        },
        {
          en: "It describes someone or something, and nothing happens yet.",
          es: "Describe a alguien o algo, y todavía no pasa nada.",
          pt: "Descreve alguém ou alguma coisa, e ainda não acontece nada.",
        },
      ],
    },
    {
      codes: ["EF35LP25", "W.3.3", "W.4.3", "W.5.3"],
      criterion: { en: "The details", es: "Los detalles", pt: "Os detalhes" },
      description: {
        en: "Details let the reader see, hear or feel what’s going on.",
        es: "Los detalles hacen ver, oír o sentir lo que ocurre.",
        pt: "Os detalhes fazem ver, ouvir ou sentir o que acontece.",
      },
      key: "details",
      steps: [
        {
          en: "Details show one or two moments, and the rest is told fast.",
          es: "Los detalles muestran uno o dos momentos, y el resto se cuenta rápido.",
          pt: "Os detalhes mostram um ou dois momentos, e o resto é contado rápido.",
        },
        {
          en: "It has a detail, such as a color or a size, that shows little of what’s going on.",
          es: "Tiene un detalle, como un color o un tamaño, que muestra poco de lo que ocurre.",
          pt: "Tem um detalhe, como uma cor ou um tamanho, que mostra pouco do que acontece.",
        },
        {
          en: "It says what happens, with no details yet.",
          es: "Dice lo que pasa, todavía sin detalles.",
          pt: "Diz o que acontece, ainda sem detalhes.",
        },
      ],
    },
  ],
  teens: [
    {
      codes: ["EM13LP15", "W.9-10.3", "W.11-12.3"],
      criterion: { en: "The story", es: "La historia", pt: "A narrativa" },
      description: {
        en: "The events build on one another, and the ending comes from what went before.",
        es: "Los hechos se construyen unos sobre otros, y el final nace de lo anterior.",
        pt: "Os fatos se constroem uns sobre os outros, e o fim nasce do que veio antes.",
      },
      key: "events",
      steps: [
        {
          en: "The events build on one another, but the ending feels added on.",
          es: "Los hechos se construyen unos sobre otros, pero el final parece añadido.",
          pt: "Os fatos se constroem uns sobre os outros, mas o fim parece acrescentado.",
        },
        {
          en: "The events follow one another in time, and few lead to the next.",
          es: "Los hechos se siguen en el tiempo, y pocos llevan al siguiente.",
          pt: "Os fatos se seguem no tempo, e poucos levam ao próximo.",
        },
        {
          en: "The events could come in any order.",
          es: "Los hechos podrían ir en cualquier orden.",
          pt: "Os fatos poderiam vir em qualquer ordem.",
        },
      ],
    },
    {
      codes: ["EM13LP15", "W.9-10.3", "W.11-12.3"],
      criterion: { en: "The voice", es: "La voz", pt: "A voz" },
      description: {
        en: "Chosen words and details give it a voice of its own and show people from the inside.",
        es: "Las palabras y los detalles le dan una voz propia y muestran a las personas por dentro.",
        pt: "As palavras e os detalhes dão uma voz própria e mostram as pessoas por dentro.",
      },
      key: "details",
      steps: [
        {
          en: "It has a voice of its own, but people are seen mostly from the outside.",
          es: "Tiene una voz propia, pero a las personas se las ve sobre todo por fuera.",
          pt: "Tem uma voz própria, mas as pessoas são vistas quase só por fora.",
        },
        {
          en: "A line here and there has a voice, and the rest could be anyone’s.",
          es: "Alguna línea tiene voz, y el resto podría ser de cualquiera.",
          pt: "Uma ou outra linha tem voz, e o resto poderia ser de qualquer um.",
        },
        {
          en: "The words are general, and the people are only names.",
          es: "Las palabras son generales, y las personas son solo nombres.",
          pt: "As palavras são gerais, e as pessoas são só nomes.",
        },
      ],
    },
  ],
  youngTeens: [
    {
      codes: ["EF67LP30", "EF89LP35", "W.6.3", "W.7.3", "W.8.3"],
      criterion: { en: "What happens", es: "Lo que pasa", pt: "O enredo" },
      description: {
        en: "Someone wants or faces something, it changes along the way, and the ending answers it.",
        es: "Alguien quiere o enfrenta algo, eso cambia en el camino, y el final le responde.",
        pt: "Alguém quer ou enfrenta algo, isso muda no caminho, e o fim responde.",
      },
      key: "events",
      steps: [
        {
          en: "Someone wants or faces something and it changes, but the ending doesn’t answer it.",
          es: "Alguien quiere o enfrenta algo y eso cambia, pero el final no le responde.",
          pt: "Alguém quer ou enfrenta algo e isso muda, mas o fim não responde.",
        },
        {
          en: "Someone wants or faces something, and nothing changes along the way.",
          es: "Alguien quiere o enfrenta algo, y nada cambia en el camino.",
          pt: "Alguém quer ou enfrenta algo, e nada muda no caminho.",
        },
        {
          en: "Things happen, with nobody who wants or faces anything.",
          es: "Pasan cosas, sin nadie que quiera o enfrente algo.",
          pt: "Coisas acontecem, sem ninguém que queira ou enfrente algo.",
        },
      ],
    },
    {
      codes: ["EF67LP30", "EF89LP35", "W.6.3", "W.7.3", "W.8.3"],
      criterion: { en: "The details", es: "Los detalles", pt: "Os detalhes" },
      description: {
        en: "Exact details and speech show the place and the people, more than they tell.",
        es: "Detalles exactos y diálogos muestran el lugar y a las personas, más que contarlos.",
        pt: "Detalhes exatos e falas mostram o lugar e as pessoas, mais do que contam.",
      },
      key: "details",
      steps: [
        {
          en: "Exact details show the place or the people, but not both.",
          es: "Los detalles exactos muestran el lugar o a las personas, pero no ambos.",
          pt: "Detalhes exatos mostram o lugar ou as pessoas, mas não os dois.",
        },
        {
          en: "A few details, and most of it is told, such as “it was nice”.",
          es: "Hay algunos detalles, y casi todo se cuenta, como “fue bonito”.",
          pt: "Há alguns detalhes, e quase tudo é contado, como “foi legal”.",
        },
        {
          en: "It says what happened, and the place and the people stay blank.",
          es: "Dice lo que pasó, y no se ve el lugar ni a las personas.",
          pt: "Diz o que aconteceu, e não dá para ver o lugar nem as pessoas.",
        },
      ],
    },
  ],
};
