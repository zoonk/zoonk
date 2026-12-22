import { type Lang } from "../../stage.mts";

type Words = {
  ask: string;
  askTall: string;
  build: string;
  career: string;
  exam: { ask: string; name: string };
  /** The goals that flash past, one every sixteenth note. */
  fast: readonly string[];
  flip: { from: string; to: string };
  goal: string;
  hole: string;
  invest: string;
  music: string;
  /** The last line: it's the viewer's turn. */
  nudge: string;
  plan: string;
  slower: string;
  start: string;
  /** Two goals the cursor tries out at the end, short enough to type in a breath. */
  tries: readonly [string, string];
  want: string;
};

/**
 * Every word in the film. A goal is something Zoonk teaches: learned by reading, answering, speaking
 * or solving on a phone, never with the hands or the body. Portuguese is written, not translated. A
 * `\n` breaks the vertical cut.
 */
export const WORDS: Record<Lang, Words> = {
  en: {
    ask: "What do you want to learn?",
    askTall: "What do you\nwant to learn?",
    build: "Build my plan",
    career: "switch\ncareers",
    exam: { ask: "ace the", name: "SAT" },
    fast: [
      "learn\nSQL",
      "understand\nKant",
      "speak\nJapanese",
      "pass\nthe bar",
      "code in\nPython",
      "do\ncalculus",
      "read\nDante",
      "explain\ninflation",
      "learn\nanatomy",
      "master\nstatistics",
      "name\nstars",
      "design\napps",
    ],
    flip: { from: "speak\nSpanish", to: "hablar\nespañol" },
    goal: "understand black holes",
    hole: "understand black holes",
    invest: "invest",
    music: "read\nmusic",
    nudge: "Finish the sentence.",
    plan: "Here’s\nyour plan.",
    slower: "Slower",
    start: "Now\nlearn it.",
    tries: ["code", "do math"],
    want: "I want to",
  },
  pt: {
    ask: "O que você quer aprender?",
    askTall: "O que você\nquer aprender?",
    build: "Montar meu plano",
    career: "mudar de\ncarreira",
    exam: { ask: "passar no", name: "Enem" },
    fast: [
      "aprender\nSQL",
      "entender\nKant",
      "falar\njaponês",
      "passar\nna OAB",
      "programar\nem Python",
      "fazer\ncálculo",
      "ler\nMachado",
      "entender\na inflação",
      "trabalhar\ncom dados",
      "aprender\nestatística",
      "passar num\nconcurso",
      "ler um\nbalanço",
    ],
    flip: { from: "falar\ninglês", to: "speak\nEnglish" },
    goal: "entender buracos negros",
    hole: "entender buracos negros",
    invest: "investir",
    music: "ler\npartitura",
    nudge: "Complete a frase.",
    plan: "Seu plano\ntá na mão.",
    slower: "Devagar",
    start: "Bora\naprender.",
    tries: ["traduzir", "programar"],
    want: "Quero",
  },
};
