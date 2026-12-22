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
  guitar: string;
  hole: string;
  invest: string;
  /** The last line: it's the viewer's turn. */
  nudge: string;
  plan: string;
  slower: string;
  start: string;
  /** Two goals the cursor tries out at the end, short enough to type in a breath. */
  tries: readonly [string, string];
  want: string;
};

/** Every word in the film. Portuguese is written, not translated. A `\n` breaks the vertical cut. */
export const WORDS: Record<Lang, Words> = {
  en: {
    ask: "What do you want to learn?",
    askTall: "What do you\nwant to learn?",
    build: "Build my plan",
    career: "switch\ncareers",
    exam: { ask: "ace the", name: "SAT" },
    fast: [
      { lines: "bake\nbread" },
      { lines: "learn\nSQL" },
      { lines: "fix my\nbike" },
      { lines: "play\nchess" },
      { lines: "write\na novel" },
      { lines: "pass\nthe bar" },
      { lines: "read\nDante" },
      { lines: "draw\nhands" },
      { lines: "cook\nThai" },
      { lines: "train\nmy dog" },
      { lines: "name\nstars" },
      { lines: "do my\ntaxes" },
    ],
    flip: { from: "speak\nSpanish", to: "hablar\nespañol" },
    goal: "understand black holes",
    guitar: "play\nguitar",
    hole: "understand black holes",
    invest: "invest",
    nudge: "Finish the sentence.",
    plan: "Here’s\nyour plan.",
    slower: "Slower",
    start: "Now\nlearn it.",
    tries: ["code", "debate"],
    want: "I want to",
  },
  pt: {
    ask: "O que você quer aprender?",
    askTall: "O que você\nquer aprender?",
    build: "Montar meu plano",
    career: "mudar de\ncarreira",
    exam: { ask: "passar no", name: "Enem" },
    fast: [
      { lines: "fazer\npão" },
      { lines: "aprender\nSQL" },
      { lines: "abrir\num café" },
      { lines: "jogar\nxadrez" },
      { lines: "escrever\num livro" },
      { lines: "passar\nna OAB" },
      { lines: "ler\nMachado" },
      { lines: "desenhar\nmãos" },
      { lines: "falar em\npúblico" },
      { lines: "treinar\nmeu cão" },
      { lines: "tirar\nfotos" },
      { lines: "dançar\nsamba" },
    ],
    flip: { from: "falar\ninglês", to: "speak\nEnglish" },
    goal: "entender buracos negros",
    guitar: "tocar\nviolão",
    hole: "entender buracos negros",
    invest: "investir",
    nudge: "Complete a frase.",
    plan: "Seu plano\ntá na mão.",
    slower: "Devagar",
    start: "Bora\naprender.",
    tries: ["cantar", "debater"],
    want: "Quero",
  },
};
