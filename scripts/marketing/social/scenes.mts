import { type Ground } from "../store/composition.mts";
import { type Lang } from "./pieces.mts";
import { type Kit } from "./sheet.mts";

type Words = Record<Lang, readonly [string, string]>;

export type Scene = {
  ground: Ground;
  /** Loose tools around the main piece. A carousel replaces them with the ones that cross its slides. */
  loose?: (kit: Kit) => string;
  /** Shows a feature the free plan lacks, so the picture says so. */
  plus?: true;
  /** 4:5, 400 × 500. */
  tall: (kit: Kit) => string;
  /** 16:9, 640 × 360, with the headline in the left half. */
  wide: (kit: Kit) => string;
  words: Words;
};

/** One idea each: two short lines, one real piece of the app doing it, one character reacting. */
export const SCENES = {
  call: {
    ground: "mint",
    tall: ({ piece, zu }) =>
      zu("happy", { turn: 7, width: 146, x: 236, y: 88 }) +
      piece("call", { turn: -2, width: 316, x: 24, y: 194 }) +
      piece("callReview", { turn: 1, width: 300, x: 72, y: 352 }),
    wide: ({ piece, zu }) =>
      zu("happy", { turn: -4, width: 196, x: 70, y: 152 }) +
      piece("call", { turn: -2, width: 268, x: 340, y: 32 }) +
      piece("callReview", { turn: 1, width: 262, x: 356, y: 176 }),
    words: {
      en: ["Practice the call", "before you make it."],
      pt: ["Treine a conversa", "antes de ligar."],
    },
  },
  change: {
    ground: "mint",
    tall: ({ piece, zu }) =>
      zu("cheer", { turn: 6, width: 156, x: 226, y: 110 }) +
      piece("change", { turn: -1, width: 322, x: 36, y: 222 }),
    wide: ({ piece, zu }) =>
      zu("cheer", { turn: -4, width: 196, x: 70, y: 152 }) +
      piece("change", { turn: 2, width: 276, x: 344, y: 82 }),
    words: { en: ["Just say it.", "Your plan changes."], pt: ["É só pedir.", "Seu plano muda."] },
  },
  earth: {
    ground: "peach",
    tall: ({ art, piece, zu }) =>
      art("world", { turn: -4, width: 300, x: 22, y: 134 }) +
      zu("think", { turn: 8, width: 158, x: 244, y: 278 }) +
      piece("labels", { turn: 1, width: 330, x: 32, y: 392 }),
    wide: ({ art, piece, zu }) =>
      zu("think", { turn: -4, width: 192, x: 70, y: 154 }) +
      art("world", { turn: 4, width: 262, x: 344, y: 26 }) +
      piece("labels", { turn: -2, width: 262, x: 344, y: 250 }),
    words: { en: ["What’s hiding", "at number 3?"], pt: ["O que tem", "no número 3?"] },
  },
  essay: {
    ground: "light",
    tall: ({ piece, zu }) =>
      zu("happy", { turn: 7, width: 150, x: 230, y: 88 }) +
      piece("essay", { turn: -1, width: 304, x: 40, y: 212 }),
    wide: ({ piece, zu }) =>
      zu("happy", { turn: -4, width: 192, x: 70, y: 154 }) +
      piece("essay", { turn: 2, width: 262, x: 352, y: 34 }),
    words: { en: ["Write it.", "See what to fix."], pt: ["Escreva.", "Veja o que melhorar."] },
  },
  exam: {
    ground: "blue",
    tall: ({ piece, zu }) =>
      piece("chart", { cut: 275, turn: -3, width: 288, x: 16, y: 120 }) +
      zu("wow", { turn: 7, width: 142, x: 268, y: 222 }) +
      piece("options", { turn: 1, width: 236, x: 40, y: 366 }),
    wide: ({ piece, zu }) =>
      zu("wow", { turn: -4, width: 186, x: 60, y: 158 }) +
      piece("chart", { cut: 275, turn: 3, width: 226, x: 356, y: 18 }) +
      piece("options", { turn: -2, width: 236, x: 340, y: 212 }),
    words: {
      en: ["From 400 to 500.", "Up what percent?"],
      pt: ["De 500 para 300.", "Caiu quantos %?"],
    },
  },
  lesson: {
    ground: "light",
    tall: ({ piece, zu }) =>
      piece("keys", { turn: -4, width: 370, x: 16, y: 196 }) +
      zu("kind", { turn: 6, width: 137, x: 128, y: 91 }) +
      piece("verdict", { tint: "#e6effc", width: 347, x: 27, y: 397 }),
    wide: ({ piece, zu }) =>
      zu("kind", { turn: -4, width: 192, x: 70, y: 154 }) +
      piece("keys", { turn: 4, width: 300, x: 326, y: 76 }) +
      piece("verdict", { tint: "#e6effc", turn: -1, width: 288, x: 326, y: 262 }),
    words: {
      en: ["One note turns", "happy into sad."],
      pt: ["Uma nota deixa", "a música triste."],
    },
  },
  mistakes: {
    ground: "peach",
    tall: ({ piece, zu }) =>
      piece("missed", { turn: -2, width: 316, x: 24, y: 126 }) +
      piece("notebook", { turn: 2, width: 250, x: 20, y: 374 }) +
      zu("kind", { turn: 8, width: 168, x: 232, y: 300 }),
    wide: ({ piece, zu }) =>
      zu("kind", { turn: -4, width: 192, x: 70, y: 154 }) +
      piece("missed", { turn: 2, width: 262, x: 346, y: 18 }) +
      piece("notebook", { turn: -2, width: 246, x: 340, y: 236 }),
    words: { en: ["Got it wrong?", "It comes back."], pt: ["Errou?", "A questão volta."] },
  },
  mock: {
    ground: "blue",
    plus: true,
    tall: ({ piece, zu }) =>
      zu("think", { turn: 7, width: 140, x: 240, y: 92 }) +
      piece("mockClock", { cut: 72, turn: 1, width: 350, x: 25, y: 198 }) +
      piece("mockQuestion", { turn: -1, width: 350, x: 25, y: 278 }) +
      piece("mockKeys", { turn: 1, width: 350, x: 25, y: 418 }),
    wide: ({ piece, zu }) =>
      zu("think", { turn: -4, width: 176, x: 80, y: 168 }) +
      piece("mockClock", { cut: 72, turn: 2, width: 276, x: 342, y: 62 }) +
      piece("mockQuestion", { turn: -1, width: 276, x: 342, y: 130 }) +
      piece("mockKeys", { turn: 1, width: 276, x: 342, y: 240 }),
    words: { en: ["Not sure?", "Flag it, move on."], pt: ["Em dúvida?", "Marque e siga."] },
  },
  plan: {
    ground: "blue",
    loose: ({ art }) =>
      art("geometryBoard", { turn: -12, width: 141, x: -33, y: 124 }) +
      art("numberLine", { turn: 6, width: 144, x: 115, y: 142 }) +
      art("balance", { turn: -7, width: 159, x: 270, y: 127 }),
    tall: ({ piece, zu }) =>
      piece("goal", { cut: 59, width: 347, x: 27, y: 188 }) +
      piece("ready", { width: 311, x: 27, y: 261 }) +
      zu("cheer", { turn: 6, width: 167, x: 253, y: 324 }),
    wide: ({ art, piece, zu }) =>
      art("balance", { turn: -10, width: 172, x: -24, y: 256 }) +
      art("geometryBoard", { turn: 10, width: 118, x: 250, y: 240 }) +
      zu("cheer", { turn: -3, width: 192, x: 112, y: 156 }) +
      piece("goal", { cut: 59, turn: 2, width: 236, x: 382, y: 30 }) +
      piece("ready", { width: 228, x: 386, y: 88 }),
    words: {
      en: ["Type a goal.", "Get a study plan."],
      pt: ["Seu objetivo.", "Seu plano de estudos."],
    },
  },
  rest: {
    ground: "light",
    tall: ({ piece, zu }) =>
      zu("sleepy", { turn: -4, width: 172, x: 116, y: 88 }) +
      piece("today", { turn: 1, width: 356, x: 22, y: 226 }),
    wide: ({ piece, zu }) =>
      zu("sleepy", { turn: -4, width: 206, x: 60, y: 140 }) +
      piece("today", { turn: 2, width: 268, x: 350, y: 30 }),
    words: {
      en: ["Take a day off.", "Nothing piles up."],
      pt: ["Tire uma folga.", "Nada se acumula."],
    },
  },
  triangle: {
    ground: "purple",
    tall: ({ art, zu }) =>
      art("geometryBoard", { turn: -6, width: 174, x: 17, y: 130 }) +
      art("triangle", { turn: 4, width: 274, x: 102, y: 247 }) +
      zu("think", { turn: 6, width: 133, x: 237, y: 127 }),
    wide: ({ art, zu }) =>
      zu("think", { turn: -4, width: 188, x: 48, y: 160 }) +
      art("geometryBoard", { turn: -7, width: 160, x: 360, y: 16 }) +
      art("triangle", { turn: 4, width: 240, x: 380, y: 136 }),
    words: { en: ["Move a corner.", "Still 180°."], pt: ["Mova uma ponta.", "Continua 180°."] },
  },
  trickster: {
    ground: "purple",
    tall: ({ piece, trickster }) =>
      trickster("sly", { width: 240, x: 84, y: 110 }) +
      piece("duel", { turn: -2, width: 333, x: 33, y: 326 }),
    wide: ({ piece, trickster }) =>
      trickster("sly", { width: 236, x: 60, y: 128 }) +
      piece("duel", { turn: 2, width: 276, x: 344, y: 66 }),
    words: {
      en: ["Meet the Trickster.", "Can you beat him?"],
      pt: ["Este é o Pegadinha.", "Você ganha dele?"],
    },
  },
  tutor: {
    ground: "mint",
    loose: ({ art }) => art("moleculeBuilder", { turn: -7, width: 252, x: -15, y: 162 }),
    tall: ({ piece, zu }) =>
      zu("kind", { turn: 6, width: 190, x: 210, y: 133 }) +
      piece("tutor", { turn: 1, width: 356, x: 22, y: 315 }),
    wide: ({ art, piece, zu }) =>
      zu("kind", { turn: -4, width: 192, x: 70, y: 154 }) +
      art("moleculeBuilder", { turn: 5, width: 250, x: 356, y: 34 }) +
      piece("tutor", { turn: -2, width: 284, x: 338, y: 170 }),
    words: { en: ["Stuck?", "Just ask."], pt: ["Travou?", "Pergunte."] },
  },
  win: {
    ground: "purple",
    tall: ({ trickster, zu }) =>
      trickster("defeated", { width: 326, x: 18, y: 122 }) +
      zu("cheer", { turn: 6, width: 163, x: 241, y: 318 }),
    wide: ({ trickster, zu }) =>
      trickster("defeated", { width: 300, x: 330, y: 40 }) +
      zu("cheer", { turn: -4, width: 180, x: 90, y: 160 }),
    words: { en: ["End each stage", "with a win."], pt: ["Termine cada fase", "com uma vitória."] },
  },
} as const satisfies Record<string, Scene>;

type SceneId = keyof typeof SCENES;

/** A swipe that never stops: each loose tool sits across the gap between two slides. */
export const CAROUSEL: readonly SceneId[] = ["plan", "lesson", "tutor", "win"];

export function crossing({ art }: Kit) {
  return {
    /** Behind the first slide's goal, in place of its own loose tools. */
    first:
      art("geometryBoard", { turn: -12, width: 141, x: -33, y: 124 }) +
      art("balance", { turn: 5, width: 152, x: 122, y: 130 }),
    /** By where each starts on the whole strip, 400 units a slide. */
    strip: [
      { name: "numberLine", turn: -7, width: 159, x: 322, y: 130 },
      { name: "moleculeBuilder", turn: -6, width: 274, x: 722, y: 174 },
      { name: "formulaModel-simulation", turn: -6, width: 167, x: 1158, y: 145 },
    ] as const,
  };
}
