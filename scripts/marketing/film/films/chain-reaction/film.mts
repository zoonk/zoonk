/* oxlint-disable no-magic-numbers -- A film is staged in pixels and beats. */
/** "One thing leads to another": one unbroken shot of a machine, made in Blender by `chain-reaction/`. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Film, type Layer, type Moment, type Shot } from "../../stage.mts";
import { WORDS } from "./words.mts";

const FPS = 24;
const BPM = 120;
const FRAMES_PER_BEAT = (FPS * 60) / BPM;
const FRAME_DIGITS = 5;

const icon = readFileSync(
  join(import.meta.dirname, "../../../../../apps/main/src/app/icon.svg"),
).toString("base64");

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (value: number) => 1 - (1 - clamp(value)) ** 3;

/** The frame Blender drew for this beat of the film. */
function frame({ asset, height, pick, width }: Moment, beat: number): Layer {
  const number = String(Math.round(beat * FRAMES_PER_BEAT)).padStart(FRAME_DIGITS, "0");

  return {
    height,
    html: `<img src="${asset(`${pick("wide", "tall")}/${number}`)}" style="width:100%;height:100%;object-fit:cover">`,
    id: "machine",
    width,
    x: 0,
    y: 0,
  };
}

/** A soft shade behind the words, so they read over pale wood: from the corner, or from the top. */
const shade = ({ height, pick, width }: Moment, opacity: number): Layer => ({
  height,
  html: `<div style="width:100%;height:${height}px;background:${pick(
    "radial-gradient(58% 62% at 6% 100%, rgb(24 13 4 / .5), rgb(24 13 4 / .22) 50%, transparent)",
    "linear-gradient(rgb(24 13 4 / .46) 12%, rgb(24 13 4 / .3) 22%, transparent 42%)",
  )}"></div>`,
  id: "shade",
  opacity,
  width,
  x: 0,
  y: 0,
});

type Word = { from: number; to: number; word: keyof (typeof WORDS)["en"] };

/** One word per machine, there while the ball is. */
const NAMES: readonly Word[] = [
  { from: 7.25, to: 11.75, word: "history" },
  { from: 13, to: 21.75, word: "gravity" },
  { from: 23.25, to: 27.5, word: "algebra" },
  { from: 28, to: 33.25, word: "music" },
  { from: 35.75, to: 43, word: "speak" },
  { from: 44, to: 51.25, word: "exam" },
];

function name(now: Moment, beat: number): Layer[] {
  const shown = NAMES.find(({ from, to }) => beat >= from && beat < to + 0.5);

  if (!shown) {
    return [];
  }

  const { lang, pick } = now;
  const come = ease((beat - shown.from) * 2);
  const opacity = Math.min(come, 1 - clamp((beat - shown.to) * 2));
  const size = pick(104, 116);
  // Tall: on the wall over the machine, under the app's own tabs.
  const y = pick(890, 290);

  return [
    shade(now, opacity),
    {
      fit: pick(1000, 820),
      html: `<div style="font-size:${size}px;font-weight:700;letter-spacing:-.045em;line-height:1;color:#fff;white-space:nowrap;width:max-content;text-shadow:0 2px 24px rgb(30 18 6 / .45)">${WORDS[lang][shown.word]}</div>`,
      id: "name",
      opacity,
      width: 1200,
      x: pick(100, 120),
      y: y + (1 - come) * 18,
    },
  ];
}

const TITLE = 56.5;
const PLAIN = 59.5;
const ADDRESS = 61.5;
const INK = "#2b1a0c";

/** The close: the title on the wall over the whole table, what the app does, and where. */
function close(now: Moment, beat: number): Layer[] {
  const { lang, pick } = now;
  const words = WORDS[lang];

  const line = (id: string, from: number, html: string, x: number, y: number): Layer[] => {
    const come = ease((beat - from) / 1.2);

    return come > 0
      ? [
          {
            fit: pick(1720, 840),
            html,
            id,
            opacity: come,
            width: pick(1720, 840),
            x,
            y: y + (1 - come) * 24,
          },
        ]
      : [];
  };

  const text = (size: number, weight: number, body: string) =>
    `<div style="font-size:${size}px;font-weight:${weight};letter-spacing:-.045em;line-height:1.04;color:${INK};width:max-content;margin:${pick("0 auto", "0")};white-space:nowrap">${body}</div>`;

  return [
    ...line(
      "title",
      TITLE,
      text(pick(132, 112), 700, words.end.replace("\n", pick(" ", "<br>"))),
      pick(100, 120),
      pick(120, 285),
    ),
    ...line("plain", PLAIN, text(pick(54, 46), 500, words.plain), pick(100, 120), pick(290, 540)),
    ...line(
      "address",
      ADDRESS,
      `<div style="display:flex;gap:16px;align-items:center;justify-content:${pick("center", "flex-start")};font-size:${pick(56, 56)}px;font-weight:700;letter-spacing:-.045em;color:${INK}"><img src="data:image/svg+xml;base64,${icon}" style="width:64px">zoonk.com</div>`,
      pick(100, 120),
      pick(388, 625),
    ),
  ];
}

/** Where words and sounds start from. The picture runs through them without a cut. */
const SHOTS = [
  ["press", 7],
  ["history", 5],
  ["gravity", 11],
  ["algebra", 5],
  ["music", 6],
  ["speak", 9],
  ["exam", 9],
  ["end", 16],
] as const;

const shots: Shot[] = SHOTS.map(([title, beats], index) => {
  const start = SHOTS.slice(0, index).reduce((sum, [, before]) => sum + before, 0);

  return {
    beats,
    draw: (now) => {
      const beat = start + now.beat;
      return { layers: [frame(now, beat), ...name(now, beat), ...close(now, beat)] };
    },
    name: title,
  };
});

/** @lintignore The renderer imports the film it's asked for. */
export const film: Film = { bpm: BPM, fps: FPS, paper: false, shots };
