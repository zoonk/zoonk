import { type Lang } from "../../stage.mts";

type Fast = { lines: string; wide?: string };

type Words = {
  ask: string;
  askTall: string;
  build: string;
  career: string;
  exam: { ask: string; name: string };
  /** The goals that flash past, one every sixteenth note. */
  fast: readonly Fast[];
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
      { lines: "learn\nSQL" },
      { lines: "understand\nKant" },
      { lines: "speak\nJapanese" },
      { lines: "pass\nthe bar" },
      { lines: "code in\nPython" },
      { lines: "do\ncalculus" },
      { lines: "read\nDante" },
      { lines: "explain\ninflation" },
      { lines: "learn\nanatomy" },
      { lines: "master\nstatistics" },
      { lines: "name\nstars" },
      { lines: "design\napps" },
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
      { lines: "aprender\nSQL" },
      { lines: "entender\nKant" },
      { lines: "falar\njaponês" },
      { lines: "passar\nna OAB" },
      { lines: "programar\nem Python" },
      { lines: "fazer\ncálculo" },
      { lines: "ler\nMachado" },
      { lines: "entender\na inflação" },
      { lines: "trabalhar\ncom dados" },
      { lines: "aprender\nestatística" },
      { lines: "passar num\nconcurso" },
      { lines: "ler um\nbalanço" },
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
