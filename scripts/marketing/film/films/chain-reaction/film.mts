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
    "linear-gradient(rgb(24 13 4 / .5) 9%, rgb(24 13 4 / .36) 19%, transparent 28%)",
  )}"></div>`,
  id: "shade",
  opacity,
  width,
  x: 0,
  y: 0,
});

type Word = {
  from: number;
  /** Wide, right at the bottom, so the ball never rolls behind it. */
  low?: boolean;
  to: number;
  word: keyof (typeof WORDS)["en"];
};

/** One word per machine, there while the ball is. */
const NAMES: readonly Word[] = [
  { from: 8.25, to: 12.5, word: "history" },
  { from: 13.5, low: true, to: 19.25, word: "gravity" },
  { from: 21, to: 27, word: "algebra" },
  { from: 28, to: 33.25, word: "music" },
  { from: 35.75, low: true, to: 42.5, word: "speak" },
  { from: 43.75, low: true, to: 46.5, word: "exam" },
];

function name(now: Moment, beat: number): Layer[] {
  const shown = NAMES.find(({ from, to }) => beat >= from && beat < to + 0.5);

  if (!shown) {
    return [];
  }

  const { lang, pick } = now;
  const come = ease((beat - shown.from) * 2);
  const opacity = Math.min(come, 1 - clamp((beat - shown.to) * 2));
  const size = pick(130, 145);
  // Tall: on the wall over the machine, under the app's own tabs.
  const y = pick(shown.low ? 916 : 850, 280);

  return [
    shade(now, opacity),
    {
      fit: pick(1080, 840),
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
  `<div style="font-size:${size}px;font-weight:${weight};letter-spacing:-.045em;line-height:1.02;color:#fff;width:max-content;white-space:nowrap;text-shadow:0 2px 14px rgb(30 18 6 / .45),0 0 70px rgb(30 18 6 / .55)">${body.replaceAll("\n", "<br>")}</div>`;

/** The close: the title on the shaded wall over the table, what the app does, and where. */
function close(now: Moment, beat: number): Layer[] {
  const { lang, pick } = now;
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
    ...line("title", TITLE, text(pick(110, 116), 700, lay(words.end)), pick(64, 275)),
    ...line("plain", PLAIN, text(pick(74, 72), 600, lay(words.plain)), pick(192, 532)),
    ...line(
      "address",
      ADDRESS,
      `<div style="display:flex;gap:16px;align-items:center;width:max-content;font-size:${pick(58, 62)}px;font-weight:700;letter-spacing:-.045em;color:#fff;text-shadow:0 2px 14px rgb(30 18 6 / .45),0 0 70px rgb(30 18 6 / .55)"><img src="data:image/svg+xml;base64,${icon}" style="width:66px;filter:invert(1)">zoonk.com</div>`,
      pick(296, 704),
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

/**
 * The thumbnail and the vertical cover: the ball on the first dominoes, and the title. No phone is in
 * it, so both languages share one picture, beside their folders.
 */
const cover: Shot = {
  beats: 1,
  draw: ({ asset, height, lang, pick, width }) => ({
    layers: [
      {
        height,
        html: `<img src="${asset(pick("../cover-wide", "../cover-tall"))}" style="width:100%;height:100%;object-fit:cover">`,
        id: "picture",
        width,
        x: 0,
        y: 0,
      },
      {
        height,
        html: `<div style="width:100%;height:${height}px;background:${pick(
          "linear-gradient(90deg, rgb(24 13 4 / .66), rgb(24 13 4 / .4) 45%, transparent 70%)",
          "linear-gradient(rgb(24 13 4 / .62) 20%, rgb(24 13 4 / .44) 36%, transparent 52%)",
        )}"></div>`,
        id: "shade",
        width,
        x: 0,
        y: 0,
      },
      {
        fit: pick(900, 840),
        html: text(pick(210, 170), 750, WORDS[lang].cover),
        id: "title",
        width: 1600,
        x: pick(90, 120),
        y: pick(110, 290),
      },
    ],
  }),
  name: "cover",
};

/** @lintignore The renderer imports the film it's asked for. */
export const film: Film = { bpm: BPM, fps: FPS, paper: false, shots, stills: [cover] };
