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
  { from: 8.25, to: 12.5, word: "history" },
  { from: 13.5, to: 20, word: "gravity" },
  { from: 21, to: 27, word: "algebra" },
  { from: 28, to: 33.25, word: "music" },
  { from: 35.75, to: 42.5, word: "speak" },
  { from: 43.75, to: 46.5, word: "exam" },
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
  const y = pick(866, 290);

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
const PLAIN = 58.75;
const ADDRESS = 60.25;

/** White words on the wall, line by line. */
const text = (size: number, weight: number, body: string) =>
  `<div style="font-size:${size}px;font-weight:${weight};letter-spacing:-.045em;line-height:1.02;color:#fff;width:max-content;white-space:nowrap;text-shadow:0 2px 30px rgb(30 18 6 / .5)">${body.replaceAll("\n", "<br>")}</div>`;

/** The close: the title on the shaded wall over the table, what the app does, and where. */
function close(now: Moment, beat: number): Layer[] {
  const { height, lang, pick, width } = now;
  const words = WORDS[lang];
  const shown = ease((beat - TITLE) / 1.6);

  if (shown <= 0) {
    return [];
  }

  // Wide, each line runs along the wall. Tall, they stack under the app's own tabs.
  const x = pick(650, 120);
  const fit = pick(1200, 840);
  const lay = (line: string) => pick(line.replace("\n", " "), line);

  const line = (id: string, from: number, html: string, y: number): Layer[] => {
    const come = ease((beat - from) / 1.2);

    return come > 0
      ? [{ fit, html, id, opacity: come, width: 1200, x, y: y + (1 - come) * 24 }]
      : [];
  };

  return [
    {
      height,
      html: `<div style="width:100%;height:${height}px;background:${pick(
        "radial-gradient(100% 66% at 66% 0%, rgb(24 13 4 / .74), rgb(24 13 4 / .52) 52%, transparent)",
        "linear-gradient(rgb(24 13 4 / .64) 18%, rgb(24 13 4 / .54) 38%, transparent 58%)",
      )}"></div>`,
      id: "close",
      opacity: shown,
      width,
      x: 0,
      y: 0,
    },
    ...line("title", TITLE, text(pick(108, 120), 700, lay(words.end)), pick(64, 285)),
    ...line("plain", PLAIN, text(pick(72, 74), 560, lay(words.plain)), pick(190, 560)),
    ...line(
      "address",
      ADDRESS,
      `<div style="display:flex;gap:16px;align-items:center;width:max-content;font-size:${pick(58, 62)}px;font-weight:700;letter-spacing:-.045em;color:#fff;text-shadow:0 2px 30px rgb(30 18 6 / .5)"><img src="data:image/svg+xml;base64,${icon}" style="width:66px;filter:invert(1)">zoonk.com</div>`,
      pick(292, 750),
    ),
  ];
}

/** Where words and sounds start from. The picture runs through them without a cut. */
const SHOTS = [
  ["press", 8],
  ["history", 5],
  ["gravity", 8],
  ["algebra", 7],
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
