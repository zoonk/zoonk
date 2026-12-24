import { type Localized } from "../places/place-schema";

export const WRITING_KINDS = ["story", "opinion", "report"] as const;
export type WritingKind = (typeof WRITING_KINDS)[number];

type Band = "children" | "teens" | "youngTeens";

type Point = {
  /**
   * Codes from official curricula that ask for this. Only the ones in the class's own curriculum, at its
   * grade, are ever shown, so nothing here says whose each is.
   */
  codes: readonly string[];
  criterion: Localized;
  /** What doing it fully looks like at this age. */
  description: Localized;
};

const ORDER = { en: "How it’s put together", es: "Cómo está organizado", pt: "Organização" };

const CONVENTIONS = {
  en: "Spelling and punctuation",
  es: "Ortografía y puntuación",
  pt: "Ortografia e pontuação",
};

/** What every kind of text is read for, whatever it's about. */
const SHARED: Record<Band, readonly [order: Point, conventions: Point]> = {
  children: [
    {
      codes: ["EF35LP09", "W.3.4", "W.4.4", "W.5.4"],
      criterion: ORDER,
      description: {
        en: "One thing leads to the next, and each new idea starts its own paragraph.",
        es: "Una cosa lleva a la otra, y cada idea nueva empieza su propio párrafo.",
        pt: "Uma coisa leva à outra, e cada ideia nova começa um parágrafo.",
      },
    },
    {
      codes: ["EF35LP07", "EF02LP09", "L.2.2", "L.3.2", "L.4.2", "L.5.2"],
      criterion: CONVENTIONS,
      description: {
        en: "Everyday words are spelled right, and sentences start with a capital and end with a mark.",
        es: "Las palabras de todos los días están bien escritas, y cada oración empieza con mayúscula y termina con su signo.",
        pt: "As palavras do dia a dia estão escritas certo, e as frases começam com maiúscula e terminam com o sinal.",
      },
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
    },
    {
      codes: ["EM13LP15", "L.9-10.2", "L.11-12.2"],
      criterion: CONVENTIONS,
      description: {
        en: "Spelling, agreement and punctuation are right, long sentences included.",
        es: "La ortografía, la concordancia y la puntuación están bien, también en las oraciones largas.",
        pt: "Ortografia, concordância e pontuação estão certas, também nas frases longas.",
      },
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
    },
    {
      codes: ["EF67LP32", "EF08LP04", "EF09LP04", "L.6.2", "L.7.2", "L.8.2"],
      criterion: CONVENTIONS,
      description: {
        en: "Words are spelled right, and commas and full stops help the reader follow.",
        es: "Las palabras están bien escritas, y las comas y los puntos ayudan a seguir la lectura.",
        pt: "As palavras estão escritas certo, e as vírgulas e os pontos ajudam a acompanhar.",
      },
    },
  ],
};

const OWN: Record<WritingKind, Record<Band, readonly [Point, Point]>> = {
  opinion: {
    children: [
      {
        codes: ["EF35LP15", "W.2.1", "W.3.1", "W.4.1", "W.5.1"],
        criterion: { en: "The opinion", es: "La opinión", pt: "A opinião" },
        description: {
          en: "It says clearly what the writer thinks.",
          es: "Dice con claridad lo que piensa quien escribe.",
          pt: "Diz com clareza o que quem escreve pensa.",
        },
      },
      {
        codes: ["EF35LP15", "W.2.1", "W.3.1", "W.4.1", "W.5.1"],
        criterion: { en: "The reasons", es: "Las razones", pt: "Os motivos" },
        description: {
          en: "It gives reasons, each with something from real life that shows it.",
          es: "Da razones, cada una con algo de la vida real que la muestra.",
          pt: "Dá motivos, cada um com algo da vida real que mostra por quê.",
        },
      },
    ],
    teens: [
      {
        codes: ["EM13LP05", "W.9-10.1", "W.11-12.1"],
        criterion: { en: "The position", es: "La postura", pt: "A tese" },
        description: {
          en: "It takes a precise position and keeps to it, saying where it stops applying.",
          es: "Toma una postura precisa y la sostiene, y dice hasta dónde llega.",
          pt: "Assume uma posição precisa e a sustenta, dizendo até onde ela vale.",
        },
      },
      {
        codes: ["EM13LP05", "W.9-10.1", "W.11-12.1"],
        criterion: { en: "The argument", es: "El argumento", pt: "Os argumentos" },
        description: {
          en: "It backs each claim with evidence, explains the link, and answers the strongest objection.",
          es: "Apoya cada afirmación con pruebas, explica la relación y responde a la objeción más fuerte.",
          pt: "Apoia cada afirmação em evidências, explica a ligação e responde à objeção mais forte.",
        },
      },
    ],
    youngTeens: [
      {
        codes: ["EF08LP03", "EF09LP03", "W.6.1", "W.7.1", "W.8.1"],
        criterion: { en: "The opinion", es: "La opinión", pt: "A opinião" },
        description: {
          en: "It takes a side early and stays with it to the end.",
          es: "Toma partido al principio y lo mantiene hasta el final.",
          pt: "Toma um lado logo no começo e fica com ele até o fim.",
        },
      },
      {
        codes: ["EF08LP03", "EF09LP03", "W.6.1", "W.7.1", "W.8.1"],
        criterion: { en: "The reasons", es: "Las razones", pt: "Os argumentos" },
        description: {
          en: "It backs each reason with a fact or an example, and answers someone who disagrees.",
          es: "Apoya cada razón con un dato o un ejemplo, y responde a quien no está de acuerdo.",
          pt: "Apoia cada motivo com um fato ou um exemplo e responde a quem discorda.",
        },
      },
    ],
  },
  report: {
    children: [
      {
        codes: ["EF03LP25", "EF04LP21", "EF05LP24", "EF02LP22", "W.2.2", "W.3.2", "W.4.2", "W.5.2"],
        criterion: { en: "The facts", es: "Los datos", pt: "Os fatos" },
        description: {
          en: "It says what it’s about and gives true facts or what was seen.",
          es: "Dice de qué trata y da datos ciertos o lo que se observó.",
          pt: "Diz do que trata e dá fatos verdadeiros ou o que foi observado.",
        },
      },
      {
        codes: ["EF03LP25", "EF04LP21", "EF05LP24", "W.2.2", "W.3.2", "W.4.2", "W.5.2"],
        criterion: { en: "The why", es: "El porqué", pt: "O porquê" },
        description: {
          en: "It explains the facts, so someone who wasn’t there would understand.",
          es: "Explica los datos, para que lo entienda alguien que no estuvo ahí.",
          pt: "Explica os fatos, para quem não estava lá entender.",
        },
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
      },
      {
        codes: ["EM13LP34", "W.9-10.2", "W.11-12.2"],
        criterion: { en: "The explanation", es: "La explicación", pt: "A explicação" },
        description: {
          en: "It shows how the facts lead to the conclusion, and what they can’t tell.",
          es: "Muestra cómo los datos llevan a la conclusión y qué no alcanzan a decir.",
          pt: "Mostra como os dados levam à conclusão e o que eles não conseguem dizer.",
        },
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
      },
      {
        codes: ["EF69LP36", "W.6.2", "W.7.2", "W.8.2"],
        criterion: { en: "The why", es: "El porqué", pt: "O porquê" },
        description: {
          en: "It explains what the facts mean, and claims no more than they show.",
          es: "Explica qué significan los datos y no afirma más de lo que muestran.",
          pt: "Explica o que os fatos significam e não afirma mais do que eles mostram.",
        },
      },
    ],
  },
  story: {
    children: [
      {
        codes: ["EF35LP25", "EF12LP05", "W.2.3", "W.3.3", "W.4.3", "W.5.3"],
        criterion: { en: "What happens", es: "Lo que pasa", pt: "O que acontece" },
        description: {
          en: "Something happens to someone, and it comes to an end.",
          es: "Le pasa algo a alguien, y llega a un final.",
          pt: "Alguma coisa acontece com alguém e chega a um fim.",
        },
      },
      {
        codes: ["EF35LP25", "W.3.3", "W.4.3", "W.5.3"],
        criterion: { en: "The details", es: "Los detalles", pt: "Os detalhes" },
        description: {
          en: "Details let the reader see, hear or feel what’s going on.",
          es: "Los detalles hacen ver, oír o sentir lo que ocurre.",
          pt: "Os detalhes fazem ver, ouvir ou sentir o que acontece.",
        },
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
      },
      {
        codes: ["EM13LP15", "W.9-10.3", "W.11-12.3"],
        criterion: { en: "The voice", es: "La voz", pt: "A voz" },
        description: {
          en: "Chosen words and details give it a voice of its own and show people from the inside.",
          es: "Las palabras y los detalles le dan una voz propia y muestran a las personas por dentro.",
          pt: "As palavras e os detalhes dão uma voz própria e mostram as pessoas por dentro.",
        },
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
      },
      {
        codes: ["EF67LP30", "EF89LP35", "W.6.3", "W.7.3", "W.8.3"],
        criterion: { en: "The details", es: "Los detalles", pt: "Os detalhes" },
        description: {
          en: "Exact details and speech show the place and the people, more than they tell.",
          es: "Detalles exactos y diálogos muestran el lugar y a las personas, más que contarlos.",
          pt: "Detalhes exatos e falas mostram o lugar e as pessoas, mais do que contam.",
        },
      },
    ],
  },
};

const OLDEST_CHILD = 10;
const OLDEST_YOUNG_TEEN = 14;

export function getWritingBand(age: number): Band {
  if (age <= OLDEST_CHILD) {
    return "children";
  }

  return age <= OLDEST_YOUNG_TEEN ? "youngTeens" : "teens";
}

/** What a text of this kind is read for at this age, ideas first and spelling last. */
export function listRubricPoints({ age, kind }: { age: number; kind: WritingKind }): Point[] {
  const band = getWritingBand(age);
  return [...OWN[kind][band], ...SHARED[band]];
}
