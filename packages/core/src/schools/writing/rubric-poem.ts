import { type PoemRubrics } from "./rubric-bands";

/**
 * What a poem shows, how it sounds and where its lines end. Paragraphs and linking words say nothing of one, so it has
 * these in place of the points every other kind shares. Brazil's list asks for poems in the first two grades and from
 * the 6th on, and in between only to read them. The Common Core names no poem among what students write, so its codes
 * are here for words alone.
 */
export const POEM_POINTS: PoemRubrics = {
  children: [
    {
      codes: ["EF12LP05"],
      criterion: { en: "What it shows", es: "Lo que muestra", pt: "O que mostra" },
      description: {
        en: "It makes the reader see, hear or feel something.",
        es: "Hace ver, oír o sentir algo.",
        pt: "Faz ver, ouvir ou sentir alguma coisa.",
      },
      key: "showing",
      steps: [
        {
          en: "One part makes the reader see, hear or feel something, and another only explains it.",
          es: "Una parte hace ver, oír o sentir algo, y otra solo lo explica.",
          pt: "Uma parte faz ver, ouvir ou sentir alguma coisa, e outra só explica.",
        },
        {
          en: "It names a thing or a feeling, and doesn’t show it.",
          es: "Nombra una cosa o un sentimiento, y no lo muestra.",
          pt: "Diz o nome de uma coisa ou de um sentimento, e não mostra.",
        },
        {
          en: "The reader can’t tell what it’s about yet.",
          es: "Todavía no se sabe de qué habla.",
          pt: "Ainda não dá para saber do que fala.",
        },
      ],
    },
    {
      codes: ["EF12LP05", "EF12LP07", "L.3.3", "L.4.3"],
      criterion: { en: "The sound", es: "El sonido", pt: "O som" },
      description: {
        en: "Read aloud, it has a sound of its own: a rhythm, a word that comes back or a rhyme.",
        es: "Al leerlo en voz alta, suena de una manera propia: un ritmo, una palabra que vuelve o una rima.",
        pt: "Lido em voz alta, tem um som próprio: um ritmo, uma palavra que volta ou uma rima.",
      },
      key: "sound",
      steps: [
        {
          en: "It has a sound of its own, and loses it in a line or two.",
          es: "Suena de una manera propia, y la pierde en uno o dos versos.",
          pt: "Tem um som próprio, e perde esse som em um ou dois versos.",
        },
        {
          en: "It has a rhyme or a word that comes back, and it says little.",
          es: "Tiene una rima o una palabra que vuelve, y dice poco.",
          pt: "Tem uma rima ou uma palavra que volta, e ela diz pouco.",
        },
        {
          en: "Read aloud, it has no sound of its own yet.",
          es: "Al leerlo en voz alta, todavía no suena de una manera propia.",
          pt: "Lido em voz alta, ainda não tem um som próprio.",
        },
      ],
    },
    {
      codes: ["EF12LP05"],
      criterion: { en: "The lines", es: "Los versos", pt: "Os versos" },
      description: {
        en: "Each line ends where the reader should pause, or the words make a shape on the page.",
        es: "Cada verso termina donde hay que hacer una pausa, o las palabras forman una figura en la hoja.",
        pt: "Cada verso acaba onde quem lê deve parar um pouco, ou as palavras formam um desenho na folha.",
      },
      key: "lines",
      steps: [
        {
          en: "Most lines end where the reader should pause, and one or two end anywhere.",
          es: "Casi todos los versos terminan donde hay que hacer una pausa, y uno o dos en cualquier parte.",
          pt: "Quase todos os versos acabam onde quem lê deve parar, e um ou dois em qualquer lugar.",
        },
        {
          en: "It has lines, and they end anywhere.",
          es: "Tiene versos, y terminan en cualquier parte.",
          pt: "Tem versos, e eles acabam em qualquer lugar.",
        },
        {
          en: "It has no lines and no shape yet.",
          es: "Todavía no tiene versos ni una figura.",
          pt: "Ainda não tem versos nem desenho.",
        },
      ],
    },
  ],
  teens: [
    {
      codes: ["EM13LP54"],
      criterion: { en: "The images", es: "Las imágenes", pt: "As imagens" },
      description: {
        en: "Its images are its own, and they say what it never has to explain.",
        es: "Sus imágenes son propias, y dicen lo que nunca hace falta explicar.",
        pt: "As imagens são próprias, e dizem o que ele nunca precisa explicar.",
      },
      key: "images",
      steps: [
        {
          en: "Its images are its own, and a line explains what they already said.",
          es: "Sus imágenes son propias, y un verso explica lo que ya decían.",
          pt: "As imagens são próprias, e um verso explica o que elas já diziam.",
        },
        {
          en: "Some images are its own, beside others that everyone uses.",
          es: "Algunas imágenes son propias, junto a otras que usa todo el mundo.",
          pt: "Algumas imagens são próprias, ao lado de outras que todo mundo usa.",
        },
        {
          en: "It says what it feels or thinks, with no image yet.",
          es: "Dice lo que siente o piensa, todavía sin una imagen.",
          pt: "Diz o que sente ou pensa, ainda sem uma imagem.",
        },
      ],
    },
    {
      codes: ["EM13LP54", "L.9-10.3", "L.11-12.3"],
      criterion: { en: "The words", es: "Las palabras", pt: "As palavras" },
      description: {
        en: "Each word earns its place, and how they sound together adds to what they say.",
        es: "Cada palabra se gana su lugar, y cómo suenan juntas suma a lo que dicen.",
        pt: "Cada palavra merece o lugar que tem, e o som delas juntas soma ao que dizem.",
      },
      key: "words",
      steps: [
        {
          en: "Most words earn their place, and a few only fill the line.",
          es: "Casi todas las palabras se ganan su lugar, y algunas solo llenan el verso.",
          pt: "Quase todas as palavras merecem o lugar, e algumas só enchem o verso.",
        },
        {
          en: "A line here and there is exact, and the rest could be said any other way.",
          es: "Algún verso es exacto, y el resto podría decirse de cualquier otra manera.",
          pt: "Um ou outro verso é exato, e o resto poderia ser dito de qualquer outro jeito.",
        },
        {
          en: "The words are general, and others would do as well.",
          es: "Las palabras son generales, y otras servirían igual.",
          pt: "As palavras são gerais, e outras serviriam do mesmo jeito.",
        },
      ],
    },
    {
      codes: ["EM13LP54"],
      criterion: { en: "The form", es: "La forma", pt: "A forma" },
      description: {
        en: "Its form, fixed or free, changes how it’s read: the lines, the stanzas and the silences.",
        es: "Su forma, fija o libre, cambia cómo se lee: los versos, las estrofas y los silencios.",
        pt: "A forma, fixa ou livre, muda como se lê: os versos, as estrofes e os silêncios.",
      },
      key: "form",
      steps: [
        {
          en: "Its form changes how it’s read, and a few breaks change nothing.",
          es: "La forma cambia cómo se lee, y algunos cortes no cambian nada.",
          pt: "A forma muda como se lê, e alguns cortes não mudam nada.",
        },
        {
          en: "It keeps a form, such as a rhyme, and bends what it says to do it.",
          es: "Mantiene una forma, como una rima, y para eso tuerce lo que dice.",
          pt: "Mantém uma forma, como uma rima, e para isso torce o que diz.",
        },
        {
          en: "It has no form of its own yet.",
          es: "Todavía no tiene una forma propia.",
          pt: "Ainda não tem uma forma própria.",
        },
      ],
    },
  ],
  youngTeens: [
    {
      codes: ["EF67LP31", "EF89LP36"],
      criterion: { en: "The images", es: "Las imágenes", pt: "As imagens" },
      description: {
        en: "It shows a feeling or an idea through things the reader can see, hear or touch.",
        es: "Muestra un sentimiento o una idea con cosas que se pueden ver, oír o tocar.",
        pt: "Mostra um sentimento ou uma ideia com coisas que dá para ver, ouvir ou tocar.",
      },
      key: "images",
      steps: [
        {
          en: "It shows it through things, and then explains what they mean.",
          es: "Lo muestra con cosas, y luego explica qué significan.",
          pt: "Mostra com coisas, e depois explica o que elas querem dizer.",
        },
        {
          en: "It has an image, one that many poems already use.",
          es: "Tiene una imagen, de las que ya usan muchos poemas.",
          pt: "Tem uma imagem, dessas que muitos poemas já usam.",
        },
        {
          en: "It says the feeling or the idea, and shows nothing yet.",
          es: "Dice el sentimiento o la idea, y todavía no muestra nada.",
          pt: "Diz o sentimento ou a ideia, e ainda não mostra nada.",
        },
      ],
    },
    {
      codes: ["EF67LP31", "EF89LP36"],
      criterion: { en: "The sound", es: "El sonido", pt: "O som" },
      description: {
        en: "Its rhythm, or what it repeats or rhymes, goes with what it says.",
        es: "El ritmo, o lo que repite o rima, va con lo que dice.",
        pt: "O ritmo, ou o que ele repete ou rima, combina com o que diz.",
      },
      key: "sound",
      steps: [
        {
          en: "The sound goes with what it says, except where a word is there only to rhyme.",
          es: "El sonido va con lo que dice, salvo donde una palabra está solo para rimar.",
          pt: "O som combina com o que diz, menos onde uma palavra está lá só para rimar.",
        },
        {
          en: "It has a rhythm or rhymes, and they pull away from what it says.",
          es: "Tiene ritmo o rimas, y se alejan de lo que dice.",
          pt: "Tem ritmo ou rimas, e elas se afastam do que diz.",
        },
        {
          en: "Read aloud, it has no sound of its own yet.",
          es: "Al leerlo en voz alta, todavía no suena de una manera propia.",
          pt: "Lido em voz alta, ainda não tem um som próprio.",
        },
      ],
    },
    {
      codes: ["EF67LP31", "EF89LP36"],
      criterion: { en: "The lines", es: "Los versos", pt: "Os versos" },
      description: {
        en: "Where each line and stanza ends, or the shape on the page, changes how it’s read.",
        es: "Dónde termina cada verso y cada estrofa, o la figura en la hoja, cambia cómo se lee.",
        pt: "Onde cada verso e cada estrofe acaba, ou o desenho na folha, muda como se lê.",
      },
      key: "lines",
      steps: [
        {
          en: "Most breaks change how it’s read, and a few could be anywhere.",
          es: "Casi todos los cortes cambian cómo se lee, y algunos podrían ir en cualquier parte.",
          pt: "Quase todos os cortes mudam como se lê, e alguns poderiam estar em qualquer lugar.",
        },
        {
          en: "It looks like a poem, and would read the same with no lines.",
          es: "Parece un poema, y se leería igual sin versos.",
          pt: "Parece um poema, e daria para ler igual sem os versos.",
        },
        {
          en: "It has no lines and no shape of its own yet.",
          es: "Todavía no tiene versos ni una figura propia.",
          pt: "Ainda não tem versos nem um desenho próprio.",
        },
      ],
    },
  ],
};
