/* oxlint-disable no-magic-numbers -- Art direction in design units, including tilts and overlaps. */
import { type Ground, at } from "../store/composition.mts";
import { type Kit, type Place } from "./sheet.mts";

type Words = readonly [string, string];

export type Cover = {
  draw: (kit: Kit) => string;
  ground: Ground;
  /** Exactly what the platform asks for, so it scales nothing. */
  pixels: { height: number; width: number };
  scale: number;
  title: { size: number; width: number; x: number; y: number };
  /** A profile both languages share has only one. */
  words: { en: Words; pt?: Words };
};

const VIDEOS = 42;
const VIDEO_COLUMNS = 6;
const VIDEO_TINTS = ["#ffd6a1", "#a9f0e2", "#c9bcff", "#bcd5ff", "#ffc4cf"] as const;

/** Exactly as many as the headline says, each stopped near its start. */
function videos({ width, x, y }: Place) {
  const each = (width / VIDEO_COLUMNS) * 1.3;

  return Array.from({ length: VIDEOS }, (_, index) => {
    const column = index % VIDEO_COLUMNS;
    const row = Math.floor(index / VIDEO_COLUMNS);
    const sway = ((index * 37) % 11) - 5;
    const left = x + (column * width) / VIDEO_COLUMNS + sway * 0.7;
    const top = y + row * each * 0.61 + ((index * 23) % 9) - 4;
    const tint = VIDEO_TINTS[(index * 3 + row) % VIDEO_TINTS.length];
    const watched = 6 + ((index * 17) % 5) * 5;

    return `<div class="tile" style="${at(left, top, each, sway * 1.7)}border-radius:6px;box-shadow:0 3px 9px #00155538;background:${tint}"><svg style="display:block" viewBox="0 0 64 36"><circle cx="32" cy="16.5" r="9" fill="#10121e"/><path d="M29.4 12.2v8.6l7-4.3z" fill="white" stroke="white" stroke-linejoin="round"/><path d="M5 31.5h54" stroke="white" stroke-width="2.6" stroke-linecap="round"/><path d="M5 31.5h${watched}" stroke="#ff4d5e" stroke-width="2.6" stroke-linecap="round"/></svg></div>`;
  }).join("");
}

/** On X and LinkedIn Zu stands on the profile photo, which covers the picture from its feet down. */
export const COVERS = {
  facebook: {
    draw: ({ piece, zu }) =>
      piece("today", { turn: 3, width: 292, x: 446, y: 98 }) +
      zu("sleepy", { turn: -4, width: 132, x: 498, y: -28 }),
    ground: "light",
    pixels: { height: 630, width: 1700 },
    scale: 2.5,
    title: { size: 47, width: 308, x: 118, y: 66 },
    words: { en: ["Busy week?", "Nothing piles up."], pt: ["Semana corrida?", "Nada se acumula."] },
  },
  github: {
    draw: ({ art, zu }) =>
      art("geometryBoard", { turn: 8, width: 190, x: 656, y: -40 }) +
      art("notationPlayer", { turn: -6, width: 210, x: 458, y: 166 }) +
      art("moleculeBuilder", { turn: -7, width: 190, x: 464, y: 10 }) +
      art("balance", { turn: 6, width: 210, x: 648, y: 138 }) +
      zu("cheer", { turn: 4, width: 168, x: 556, y: 52 }),
    ground: "blue",
    pixels: { height: 600, width: 2000 },
    scale: 2.5,
    title: { size: 56, width: 394, x: 44, y: 63 },
    words: { en: ["Learn anything.", "Fork everything."] },
  },
  /** The card a link to the repository unfolds into. */
  "github-link": {
    draw: ({ art, zu }) =>
      art("geometryBoard", { turn: 8, width: 170, x: 390, y: 150 }) +
      art("moleculeBuilder", { turn: -6, width: 200, x: 168, y: 184 }) +
      art("balance", { turn: -7, width: 190, x: -44, y: 168 }) +
      zu("cheer", { turn: 4, width: 146, x: 300, y: 112 }),
    ground: "blue",
    pixels: { height: 640, width: 1280 },
    scale: 2.5,
    title: { size: 54, width: 400, x: 34, y: 26 },
    words: { en: ["Learn anything.", "Fork everything."] },
  },
  linkedin: {
    draw: ({ piece, zu }) =>
      piece("chart", { turn: -6, width: 150, x: 0, y: -36 }) +
      zu("kind", { turn: 5, width: 104, x: 484, y: 24 }) +
      piece("query", { turn: 3, width: 280, x: 576, y: 16 }),
    ground: "purple",
    pixels: { height: 256, width: 1512 },
    scale: 2,
    title: { size: 37, width: 310, x: 172, y: 22 },
    words: { en: ["The job post says SQL.", "Lesson 1 says hi."] },
  },
  "personal-linkedin": {
    draw: ({ paper, piece, zu }) =>
      paper({ turn: -7, width: 240, x: -34, y: -30 }) +
      zu("wow", { turn: 4, width: 96, x: 510, y: 74 }) +
      piece("query", { turn: 4, width: 236, x: 486, y: 8 }),
    ground: "blue",
    pixels: { height: 396, width: 1584 },
    scale: 2.5,
    title: { size: 36, width: 252, x: 218, y: 30 },
    words: {
      en: ["I coded on paper.", "You don’t have to."],
      pt: ["Programei no papel.", "Você não precisa."],
    },
  },
  "personal-x": {
    draw: ({ zu }) =>
      videos({ width: 208, x: 420, y: -8 }) + zu("wow", { turn: -3, width: 112, x: 27, y: 14 }),
    ground: "purple",
    pixels: { height: 500, width: 1500 },
    scale: 2.5,
    title: { size: 40, width: 252, x: 156, y: 62 },
    words: {
      en: ["42 videos. 0 finished.", "So I’m building Zoonk."],
      pt: ["42 vídeos. 0 até o fim.", "Por isso faço o Zoonk."],
    },
  },
  reddit: {
    draw: ({ buddy, trickster, zu }) =>
      buddy("otto", { turn: -6, width: 88, x: 2, y: 36 }) +
      buddy("beep", { turn: 5, width: 88, x: 154, y: 38 }) +
      buddy("noodle", { turn: -2, width: 84, x: 58, y: 44 }) +
      zu("happy", { turn: 2, width: 92, x: 104, y: 44 }) +
      trickster("sly", { width: 150, x: 484, y: 10 }),
    ground: "mint",
    pixels: { height: 480, width: 1600 },
    scale: 2.5,
    title: { size: 35, width: 236, x: 252, y: 61 },
    words: { en: ["No silly questions.", "Except his."], pt: ["Pergunta boba?", "Só as dele."] },
  },
  x: {
    draw: ({ piece, zu }) =>
      piece("start", { turn: 4, width: 236, x: 412, y: 26 }) +
      zu("cheer", { turn: -3, width: 112, x: 27, y: 14 }),
    ground: "blue",
    pixels: { height: 500, width: 1500 },
    scale: 2.5,
    title: { size: 45, width: 244, x: 158, y: 56 },
    words: { en: ["Where do I start?", "Right here."], pt: ["Por onde começo?", "Por aqui."] },
  },
  youtube: {
    draw: ({ art, piece, zu }) =>
      art("world", { turn: -8, width: 250, x: -60, y: 180 }) +
      art("geometryBoard", { turn: 7, width: 240, x: 60, y: -50 }) +
      art("notationPlayer", { turn: -5, width: 280, x: 120, y: 410 }) +
      art("balance", { turn: -5, width: 270, x: 400, y: -30 }) +
      art("moleculeBuilder", { turn: 6, width: 270, x: 720, y: 30 }) +
      art("curve", { turn: 8, width: 250, x: 836, y: 210 }) +
      art("numberLine", { turn: 5, width: 280, x: 480, y: 430 }) +
      piece("keys", { turn: -6, width: 280, x: 760, y: 420 }) +
      zu("cheer", { turn: 5, width: 148, x: 632, y: 198 }),
    ground: "peach",
    pixels: { height: 1440, width: 2560 },
    scale: 2.5,
    title: { size: 72, width: 380, x: 226, y: 216 },
    words: { en: ["Watched it?", "Your turn."], pt: ["Já assistiu?", "Sua vez."] },
  },
} as const satisfies Record<string, Cover>;
