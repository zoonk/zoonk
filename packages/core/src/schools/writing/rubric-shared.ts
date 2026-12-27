import { type RubricsByBand } from "./rubric-bands";

const ORDER = { en: "How it’s put together", es: "Cómo está organizado", pt: "Organização" };

export const CONVENTIONS = {
  en: "Spelling and punctuation",
  es: "Ortografía y puntuación",
  pt: "Ortografia e pontuação",
};

/** What every kind of text but a poem is read for, whatever it's about. */
export const SHARED_POINTS: RubricsByBand = {
  children: [
    {
      codes: ["EF35LP09", "W.3.4", "W.4.4", "W.5.4"],
      criterion: ORDER,
      description: {
        en: "One thing leads to the next, and each new idea starts its own paragraph.",
        es: "Una cosa lleva a la otra, y cada idea nueva empieza su propio párrafo.",
        pt: "Uma coisa leva à outra, e cada ideia nova começa um parágrafo.",
      },
      key: "order",
      steps: [
        {
          en: "One thing leads to the next, but the paragraphs don’t follow the ideas.",
          es: "Una cosa lleva a la otra, pero los párrafos no siguen las ideas.",
          pt: "Uma coisa leva à outra, mas os parágrafos não acompanham as ideias.",
        },
        {
          en: "Some of it is in order, and in places the reader has to guess what came first.",
          es: "Una parte está en orden, y en otras hay que adivinar qué pasó primero.",
          pt: "Uma parte está em ordem, e em outras é preciso adivinhar o que veio antes.",
        },
        {
          en: "The ideas come in no order yet.",
          es: "Las ideas todavía no tienen un orden.",
          pt: "As ideias ainda não têm uma ordem.",
        },
      ],
    },
    {
      codes: ["EF35LP07", "EF02LP09", "L.2.2", "L.3.2", "L.4.2", "L.5.2"],
      criterion: CONVENTIONS,
      description: {
        en: "Everyday words are spelled right, and sentences start with a capital and end with a mark.",
        es: "Las palabras de todos los días están bien escritas, y cada oración empieza con mayúscula y termina con su signo.",
        pt: "As palavras do dia a dia estão escritas certo, e as frases começam com maiúscula e terminam com o sinal.",
      },
      key: "conventions",
      steps: [
        {
          en: "Most everyday words are right, and a few capitals or end marks are missing.",
          es: "La mayoría de las palabras están bien, y faltan algunas mayúsculas o signos.",
          pt: "A maioria das palavras está certa, e faltam algumas maiúsculas ou sinais.",
        },
        {
          en: "Many everyday words or end marks are off, and it can still be read.",
          es: "Muchas palabras o signos fallan, y aun así se puede leer.",
          pt: "Muitas palavras ou sinais estão errados, e ainda dá para ler.",
        },
        {
          en: "The spelling and the missing marks make it hard to read.",
          es: "La ortografía y los signos que faltan hacen difícil leerlo.",
          pt: "A ortografia e os sinais que faltam dificultam a leitura.",
        },
      ],
    },
  ],
  teens: [
    {
      codes: ["EM13LP02", "W.9-10.4", "W.11-12.4"],
      criterion: ORDER,
      description: {
        en: "Each paragraph does one job, and the links between them show how the ideas relate.",
        es: "Cada párrafo cumple una función, y los enlaces muestran cómo se relacionan las ideas.",
        pt: "Cada parágrafo tem uma função, e as ligações mostram a relação entre as ideias.",
      },
      key: "order",
      steps: [
        {
          en: "Each paragraph does one job, but a link between them is missing or forced.",
          es: "Cada párrafo cumple una función, pero falta un enlace o está forzado.",
          pt: "Cada parágrafo tem uma função, mas falta uma ligação ou ela é forçada.",
        },
        {
          en: "There are paragraphs, but some do several jobs or repeat another.",
          es: "Hay párrafos, pero algunos cumplen varias funciones o repiten otro.",
          pt: "Há parágrafos, mas alguns têm várias funções ou repetem outro.",
        },
        {
          en: "The paragraphs don’t show how the ideas are arranged yet.",
          es: "Los párrafos todavía no muestran cómo se ordenan las ideas.",
          pt: "Os parágrafos ainda não mostram como as ideias se organizam.",
        },
      ],
    },
    {
      codes: ["EM13LP15", "L.9-10.2", "L.11-12.2"],
      criterion: CONVENTIONS,
      description: {
        en: "Spelling, agreement and punctuation are right, long sentences included.",
        es: "La ortografía, la concordancia y la puntuación están bien, también en las oraciones largas.",
        pt: "Ortografia, concordância e pontuação estão certas, também nas frases longas.",
      },
      key: "conventions",
      steps: [
        {
          en: "Right almost everywhere, with a few slips in the long sentences.",
          es: "Bien casi en todo, con algún error en las oraciones largas.",
          pt: "Certas quase sempre, com alguns deslizes nas frases longas.",
        },
        {
          en: "The same kinds of slip come back, in short sentences too.",
          es: "Los mismos errores se repiten, también en las oraciones cortas.",
          pt: "Os mesmos deslizes se repetem, também nas frases curtas.",
        },
        {
          en: "Slips in most sentences make it hard to follow.",
          es: "Hay errores en casi todas las oraciones, y cuesta seguirlo.",
          pt: "Há deslizes na maioria das frases, e fica difícil acompanhar.",
        },
      ],
    },
  ],
  youngTeens: [
    {
      codes: ["EF67LP25", "EF08LP14", "W.6.4", "W.7.4", "W.8.4"],
      criterion: ORDER,
      description: {
        en: "Each paragraph holds one idea, and linking words show how one follows from another.",
        es: "Cada párrafo tiene una idea, y los conectores muestran cómo se sigue de la anterior.",
        pt: "Cada parágrafo tem uma ideia, e as palavras de ligação mostram como uma leva à outra.",
      },
      key: "order",
      steps: [
        {
          en: "Each paragraph holds one idea, but few words link them.",
          es: "Cada párrafo tiene una idea, pero pocas palabras las conectan.",
          pt: "Cada parágrafo tem uma ideia, mas poucas palavras fazem a ligação.",
        },
        {
          en: "Some ideas have their own paragraph, and others are mixed together.",
          es: "Algunas ideas tienen su párrafo, y otras están mezcladas.",
          pt: "Algumas ideias têm seu parágrafo, e outras estão misturadas.",
        },
        {
          en: "The ideas come one after another with nothing to group them.",
          es: "Las ideas van una tras otra, sin nada que las agrupe.",
          pt: "As ideias vêm uma depois da outra, sem nada que as agrupe.",
        },
      ],
    },
    {
      codes: ["EF67LP32", "EF08LP04", "EF09LP04", "L.6.2", "L.7.2", "L.8.2"],
      criterion: CONVENTIONS,
      description: {
        en: "Words are spelled right, and commas and periods help the reader follow.",
        es: "Las palabras están bien escritas, y las comas y los puntos ayudan a seguir la lectura.",
        pt: "As palavras estão escritas certo, e as vírgulas e os pontos ajudam a acompanhar.",
      },
      key: "conventions",
      steps: [
        {
          en: "A few slips, and none of them makes the reader stop.",
          es: "Hay algunos errores, y ninguno detiene la lectura.",
          pt: "Há alguns deslizes, e nenhum interrompe a leitura.",
        },
        {
          en: "Slips in many sentences, and at times the reader has to go back.",
          es: "Hay errores en muchas oraciones, y a veces hay que volver atrás.",
          pt: "Há deslizes em muitas frases, e às vezes é preciso voltar.",
        },
        {
          en: "So many slips that it’s hard to follow.",
          es: "Hay tantos errores que cuesta seguirlo.",
          pt: "Há tantos deslizes que fica difícil acompanhar.",
        },
      ],
    },
  ],
};
