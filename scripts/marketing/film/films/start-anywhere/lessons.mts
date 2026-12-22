/* oxlint-disable no-magic-numbers -- A film is staged in pixels, beats and light. */
/** The three lessons that open inside stars. Everything is placed in the app's own pixels from the window's center. */
import { type Lang, type Layer, type Moment } from "../../stage.mts";
import { clamp, mix, ramp } from "../../start-anywhere/camera.mts";
import { type Lens, type Spot, panel, piece } from "../../start-anywhere/lens.mts";
import { BEATS } from "./beats.mts";

type Box = { height: number; width: number; x: number; y: number };
type Put = Box & { id: string; name: string };
type Touch = Spot & { at: number };

export type Lesson = {
  close: number;
  layers: (now: Moment, lens: Lens) => Layer[];
  open: number;
  /** When the answer is right, and the red sweep starts. */
  right: number;
  /** Where the learner's dot waits, clear of the words. */
  rest: Spot;
  /** Pixels of the frame for each of the app's own. */
  size: readonly [number, number];
  touches: (lang: Lang) => Touch[];
};

const APP = "#ffffff";
const CARD = "#f8f8f6";
const RIGHT = "#e2eef8";
const LINE = "#4591ea";

/** How many of these beats have come. */
const passed = (beat: number, beats: readonly number[]) => beats.filter((at) => beat >= at).length;

function set(now: Moment, lens: Lens, size: number) {
  const scaled = ({ height, width, x, y }: Box) => ({
    height: height * size,
    width: width * size,
    x: x * size,
    y: y * size,
  });

  return {
    back: (color: string) =>
      panel(lens, {
        color,
        height: lens.radius * 2,
        id: "lens",
        width: lens.radius * 2,
        x: -lens.radius,
        y: -lens.radius,
      }),
    block: (id: string, box: Box, color: string, radius = 0) =>
      panel(lens, { ...scaled(box), color, id, radius: radius * size }),
    show: ({ id, name, ...box }: Put) => piece(lens, { ...scaled(box), id, src: now.asset(name) }),
  };
}

/** The app's own bar with its verdict, coming up from the bottom of the window. */
function verdict(
  now: Moment,
  lens: Lens,
  {
    at,
    name,
    size,
    tall,
    top,
  }: { at: number; name: string; size: number; tall: number; top: number },
) {
  if (now.beat < at) {
    return [];
  }

  const put = set(now, lens, size);
  // The capture ends on the bar's own edge, which stays covered until the bar gets there.
  const rise = (1 - ramp(now.beat, at, at + 0.45)) * 190;
  const y = top + rise;

  return [
    put.block("bar-seam", { height: 40, width: 360, x: -180, y: top }, APP),
    put.block("bar", { height: 330, width: 640, x: -320, y }, RIGHT),
    put.block("bar-line", { height: 2.5, width: 640, x: -320, y }, LINE),
    put.show({ height: tall, id: "verdict", name, width: 328, x: -164, y: y + 18 }),
  ];
}

const scale: Lesson = {
  ...BEATS.scale,
  layers(now, lens) {
    const { beat, pick } = now;
    const size = pick(...scale.size);
    const put = set(now, lens, size);
    const { split, taps } = BEATS.scale;
    const done = beat >= split;
    const step = done ? taps.length + 1 : passed(beat, taps);
    const offered = beat >= (taps.at(-1) ?? 0) && !done;

    return [
      put.back(APP),
      put.show({
        height: 54,
        id: "scale-title",
        name: "scale-title",
        width: 328,
        x: -164,
        y: -198,
      }),
      put.block("scale-card", { height: 316, width: 328, x: -164, y: -126 }, CARD, 18),
      put.show({ height: 217, id: "scale", name: `scale-${step}`, width: 308, x: -154, y: -118 }),
      ...(offered
        ? [
            put.show({
              height: now.lang === "en" ? 45 : 59,
              id: "split",
              name: "split",
              width: now.lang === "en" ? 279 : 296,
              x: now.lang === "en" ? -139.5 : -148,
              y: 112,
            }),
          ]
        : [
            put.show({ height: 67, id: "keys", name: `keys-${step}`, width: 296, x: -148, y: 104 }),
          ]),
    ];
  },
  rest: { x: 0, y: 186 },
  size: [2.2, 1.9],
  touches() {
    const keys = [-114.5, 39.5, -114.5, 39.5, -39.5, 114.5];

    return [
      ...BEATS.scale.taps.map((at, index) => ({ at, x: (keys[index] ?? 0) + 16, y: 164 })),
      { at: BEATS.scale.split, x: 104, y: 152 },
      { at: BEATS.scale.right + 0.8, x: 0, y: 186 },
    ];
  },
};

/** Where each word of the reply sits in the bank, measured on the captures. */
const BANK = {
  en: [
    [34, 34],
    [49, 86],
    [279, 34],
    [122, 34],
    [192, 86],
    [126, 86],
  ],
  pt: [
    [262, 86],
    [207, 86],
    [51, 86],
    [267, 34],
    [56, 34],
    [136, 86],
  ],
} as const;

const TALK_TOP = -230;
const BANK_TOP = { en: 84, pt: 104 } as const;

const talk: Lesson = {
  ...BEATS.talk,
  layers(now, lens) {
    const { beat, lang, pick } = now;
    const size = pick(...talk.size);
    const put = set(now, lens, size);
    const step = passed(beat, BEATS.talk.taps[lang]);
    const right = beat >= BEATS.talk.right;
    const tall = { en: [261, 306], pt: [283, 328] }[lang];

    return [
      put.back(APP),
      put.show({
        // The answer takes a second row at its fourth or fifth word, and the picture with it.
        height: right || step > 3 ? (tall[1] ?? 0) : (tall[0] ?? 0),
        id: "talk",
        name: right ? "talk-right" : `talk-${step}`,
        width: 352,
        x: -176,
        y: TALK_TOP,
      }),
      put.show({
        height: 120,
        id: "bank",
        name: `bank-${step}`,
        width: 352,
        x: -176,
        y: BANK_TOP[lang],
      }),
      ...verdict(now, lens, {
        at: BEATS.talk.right,
        name: "talk-verdict",
        size,
        tall: lang === "en" ? 76 : 100,
        top: TALK_TOP + (tall[1] ?? 0) - 5,
      }),
    ];
  },
  rest: { x: 150, y: 50 },
  size: [2.12, 1.84],
  touches: (lang) => [
    ...BANK[lang].map(([x, y], index) => ({
      at: BEATS.talk.taps[lang][index] ?? 0,
      x: x - 176 + 14,
      y: BANK_TOP[lang] + y + 15,
    })),
    // Out of the way of what the app says next.
    { at: BEATS.talk.right, x: 190, y: 40 },
  ],
};

const EXAM_TOP = { en: -196, pt: -214 } as const;

const exam: Lesson = {
  ...BEATS.exam,
  layers(now, lens) {
    const { beat, lang, pick } = now;
    const size = pick(...exam.size);
    const put = set(now, lens, size);
    const step = Number(beat >= BEATS.exam.tap) + Number(beat >= BEATS.exam.right);
    const tall = { en: 287, pt: 314 }[lang];

    return [
      put.back(APP),
      put.show({
        height: tall,
        id: "exam",
        name: `exam-${step}`,
        width: 352,
        x: -176,
        y: EXAM_TOP[lang],
      }),
      ...verdict(now, lens, {
        at: BEATS.exam.right,
        name: "exam-verdict",
        size,
        tall: 76,
        top: EXAM_TOP[lang] + tall + 8,
      }),
    ];
  },
  rest: { x: 60, y: 128 },
  size: [2.2, 1.9],
  touches: (lang) => [
    { at: BEATS.exam.tap, x: 60, y: EXAM_TOP[lang] + { en: 123, pt: 150 }[lang] },
  ],
};

export const LESSONS = { exam, scale, talk } as const;

/** How open a lesson's window is. It springs a little past its size as it opens. */
export function opened({ close, open }: Lesson, beat: number) {
  const part = clamp((beat - open) / 1.5);
  const up = 1 - (1 - part) ** 4;
  return mix(0, 1, up) * (1 - ramp(beat, close, close + 0.9));
}
