/* oxlint-disable no-magic-numbers -- Places measured on the captures. */
import { type Lang } from "../../stage.mts";

/** The goal typed on the map, and the plan the app shows for it. */
export const STORY = {
  en: {
    goal: "understand black holes",
    lessons: ["What is a variable?", "Speed and velocity", "What is a force?"],
    title: "Black holes",
  },
  pt: {
    goal: "entender buracos negros",
    lessons: ["O que é uma variável?", "Velocidade", "O que é uma força?"],
    title: "Buracos negros",
  },
} as const satisfies Record<Lang, { goal: string; lessons: readonly string[]; title: string }>;

/** Where the typed goal ends after each letter, measured on the captures in the app's own pixels. */
export const CARETS = {
  en: [
    88, 98, 108, 118, 129, 135, 144, 150, 160, 170, 180, 184, 196, 200, 210, 220, 230, 234, 244,
    255, 260, 269, 278,
  ],
  pt: [
    66, 76, 85, 92, 102, 112, 122, 132, 139, 143, 154, 163, 171, 180, 190, 200, 208, 212, 223, 233,
    243, 250, 260, 269,
  ],
} as const satisfies Record<Lang, readonly number[]>;

/** What the learner tells the taxi driver, one tap a word. */
export const REPLY = {
  en: ["al", "Museo", "de", "Antropología", "por", "favor"],
  pt: ["to", "the", "Natural", "History", "Museum", "please"],
} as const satisfies Record<Lang, readonly string[]>;

/** The exam lesson's sample words, by the ones the app's own sample has. */
export const EXAM = {
  en: {
    "Move the rate and watch $1,000 grow over 20 years.":
      "What does $1,000 become in 20 years at 7% a year?",
  },
  pt: {
    "Lands at": "Distância",
    "Launch angle": "Ângulo",
    "Move the angle and watch where the ball lands.": "Com que ângulo a bola vai mais longe?",
    "Peak height": "Altura máxima",
  },
} as const satisfies Record<Lang, Record<string, string>>;

/** Every line on the film. Portuguese is written, not translated: its last line plays on "ponto", the dot. */
export const LINES = {
  en: {
    build: "Build my plan",
    end: { tall: "Start\nanywhere", wide: "Start anywhere" },
    exam: "Or ace\nthe SAT.",
    goal: "Where do you want to go?",
    plan: { tall: "Your plan,\nstep by step.", wide: "Your plan,\nstep by step." },
    question: { tall: "OK, but\nwhat is a\nvariable?", wide: "OK, but what\nis a variable?" },
    scale: "First,\nmeet x.",
    sky: "Everything\nyou could learn.",
    talk: "Or take\na taxi in\nSpanish.",
  },
  pt: {
    build: "Montar meu plano",
    end: { tall: "Comece de\nqualquer ponto", wide: "Comece de\nqualquer ponto" },
    exam: "Ou mande\nbem no\nEnem.",
    goal: "Aonde você quer chegar?",
    plan: { tall: "Seu plano,\npasso a passo.", wide: "Seu plano,\npasso a passo." },
    question: { tall: "Tá, mas o\nque é uma\nvariável?", wide: "Tá, mas o que\né uma variável?" },
    scale: "Primeiro,\no tal do x.",
    sky: "Tudo o que você\npode aprender.",
    talk: "Ou se vire\nem inglês.",
  },
} as const satisfies Record<Lang, Record<string, string | { tall: string; wide: string }>>;

/** What sits next to a variable, on the first page of the map. */
export const NEAR = {
  en: [
    "Equations",
    "Functions",
    "Formulas",
    "Graphs",
    "Inequalities",
    "Percentages",
    "Slope",
    "Averages",
  ],
  pt: [
    "Equações",
    "Funções",
    "Fórmulas",
    "Gráficos",
    "Inequações",
    "Porcentagens",
    "Inclinação da reta",
    "Médias",
  ],
} as const;

/** The rest of that page, a little farther out. */
export const PAGE = {
  en: [
    "Geometry",
    "Probability",
    "Logarithms",
    "Vectors",
    "Derivatives",
    "Matrices",
    "Trigonometry",
    "Prime numbers",
    "Integrals",
    "Statistics",
  ],
  pt: [
    "Geometria",
    "Probabilidade",
    "Logaritmos",
    "Vetores",
    "Derivadas",
    "Matrizes",
    "Trigonometria",
    "Números primos",
    "Integrais",
    "Estatística",
  ],
} as const;

/** The pages around it, one subject each. */
export const SUBJECTS = {
  en: [
    "Physics",
    "Programming",
    "Economics",
    "Chemistry",
    "Astronomy",
    "Engineering",
    "Biology",
    "Philosophy",
    "Psychology",
    "Medicine",
    "History",
    "Sociology",
  ],
  pt: [
    "Física",
    "Programação",
    "Economia",
    "Química",
    "Astronomia",
    "Engenharia",
    "Biologia",
    "Filosofia",
    "Psicologia",
    "Medicina",
    "História",
    "Sociologia",
  ],
} as const;

/** What each constellation is, in the order the map lists them. */
export const SKY = {
  en: {
    atom: "Quantum physics",
    bubble: "Languages",
    flask: "Organic chemistry",
    globe: "Geography",
    helix: "Genetics",
    note: "Music theory",
    saturn: "Planets",
    scales: "Law",
    temple: "Ancient Greece",
  },
  pt: {
    atom: "Física quântica",
    bubble: "Idiomas",
    flask: "Química orgânica",
    globe: "Geografia",
    helix: "Genética",
    note: "Teoria musical",
    saturn: "Planetas",
    scales: "Direito",
    temple: "Grécia Antiga",
  },
} as const;

/** The names of the other two stars, as they light up. */
export const BEACONS = {
  en: { exam: "SAT", talk: "Spanish" },
  pt: { exam: "Enem", talk: "Inglês" },
} as const;

/** From a variable to a black hole, each stop needing the one before it. */
export const PATH = {
  en: ["Variables", "Speed", "Forces", "Gravity", "Light", "Curved space", "Black holes"],
  pt: ["Variáveis", "Velocidade", "Forças", "Gravidade", "Luz", "Espaço-tempo", "Buracos negros"],
} as const;

/** What sits around the lessons at the other two stars. */
export const AROUND = {
  en: {
    exam: ["Ratios", "Averages", "Reading charts", "Linear equations", "Probability", "Area"],
    talk: [
      "Greetings",
      "Directions",
      "Numbers",
      "Past tense",
      "At the restaurant",
      "Asking politely",
    ],
  },
  pt: {
    exam: ["Razão e proporção", "Médias", "Ler gráficos", "Funções", "Probabilidade", "Área"],
    talk: [
      "Cumprimentos",
      "Direções",
      "Números",
      "Passado simples",
      "No restaurante",
      "Pedir com educação",
    ],
  },
} as const;
