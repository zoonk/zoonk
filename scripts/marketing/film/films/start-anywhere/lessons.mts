/* oxlint-disable no-magic-numbers -- A film is staged in pixels, beats and light. */
/** The three lessons that open inside stars. Everything is placed in the app's own pixels from the window's center. */
import { type Lang, type Layer, type Moment } from "../../stage.mts";
import { clamp, mix, ramp } from "../../start-anywhere/camera.mts";
import { type Lens, type Spot, panel, piece } from "../../start-anywhere/lens.mts";
import { BEATS } from "./beats.mts";
import { DRAG, dragged } from "./triangle.mts";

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

/** Only the bar's verdict fits the time there is to read it, so it's shown larger. */
const GROWN = 1.5;

/** The app's own bar with its verdict, coming up from the bottom of the window. */
function verdict(
  now: Moment,
  lens: Lens,
  { at, name, size, top }: { at: number; name: string; size: number; top: number },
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
    put.show({ height: 24 * GROWN, id: "verdict", name, width: 328 * GROWN, x: -164, y: y + 20 }),
  ];
}

const scale: Lesson = {
  ...BEATS.scale,
  layers(now, lens) {
    const { beat, lang, pick } = now;
    const size = pick(...scale.size);
    const put = set(now, lens, size);
    const { split, taps } = BEATS.scale;
    const done = beat >= split;
    const step = done ? taps.length + 1 : passed(beat, taps);

    const controls = () => {
      // Once it's solved there's nothing left to press.
      if (done) {
        return [];
      }

      if (beat < (taps.at(-1) ?? 0)) {
        return [
          put.show({ height: 67, id: "keys", name: `keys-${step}`, width: 296, x: -148, y: 104 }),
        ];
      }

      const [width, height] = { en: [279, 45] as const, pt: [296, 59] as const }[lang];
      return [put.show({ height, id: "split", name: "split", width, x: width / -2, y: 112 })];
    };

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
      ...controls(),
    ];
  },
  rest: { x: 0, y: 186 },
  size: [2.2, 1.9],
  touches() {
    const keys = [-114.5, 39.5, -114.5, 39.5, -39.5, 114.5];

    return [
      ...BEATS.scale.taps.map((at, index) => ({ at, x: (keys[index] ?? 0) + 16, y: 164 })),
      { at: BEATS.scale.split, x: 104, y: 152 },
      { at: BEATS.scale.right + 0.8, x: 0, y: 140 },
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
        top: TALK_TOP + (tall[1] ?? 0) - 11,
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
    { at: BEATS.talk.right + 0.2, x: 190, y: 40 },
  ],
};

/** The picture's own corner of the triangle, from the picture's top left, where the drag starts. */
const CORNER = { x: 105, y: 63 };
const BOARD = { x: -148, y: -166 };

const exam: Lesson = {
  ...BEATS.exam,
  layers(now, lens) {
    const { beat, pick } = now;
    const size = pick(...exam.size);
    const put = set(now, lens, size);
    const [from, to] = BEATS.exam.drag;
    const step = Math.round(clamp((beat - from) / (to - from)) * DRAG.steps);
    const name = beat >= BEATS.exam.right ? "right" : step;

    return [
      put.back(APP),
      put.show({
        height: 54,
        id: "exam-title",
        name: "triangle-title",
        width: 328,
        x: -164,
        y: -238,
      }),
      put.block("exam-card", { height: 306, width: 328, x: -164, y: -172 }, CARD, 18),
      put.show({ height: 254, id: "exam", name: `triangle-${name}`, width: 296, ...BOARD }),
      put.show({ height: 33, id: "sum", name: `sum-${name}`, width: 296, x: -148, y: 92 }),
      put.show({
        height: 98,
        id: "ask",
        name: beat < BEATS.exam.answer ? "ask-0" : "ask-1",
        width: 328,
        x: -164,
        y: 142,
      }),
      ...verdict(now, lens, {
        at: BEATS.exam.right + 0.1,
        name: "triangle-verdict",
        size,
        top: 138,
      }),
    ];
  },
  rest: { x: BOARD.x + CORNER.x, y: BOARD.y + CORNER.y },
  size: [2.02, 1.78],
  touches() {
    const [from, to] = BEATS.exam.drag;

    const drag = Array.from({ length: DRAG.steps + 1 }, (_, index) => {
      const { x, y } = dragged(index / DRAG.steps);

      return {
        at: mix(from, to, index / DRAG.steps),
        x: BOARD.x + CORNER.x + x,
        y: BOARD.y + CORNER.y + y,
      };
    });

    return [...drag, { at: BEATS.exam.answer, x: 30, y: 214 }];
  },
};

export const LESSONS = { exam, scale, talk } as const;

/** How open a lesson's window is. It springs a little past its size as it opens. */
export function opened({ close, open }: Lesson, beat: number) {
  const part = clamp((beat - open) / 1.5);
  const up = 1 - (1 - part) ** 4;
  return mix(0, 1, up) * (1 - ramp(beat, close, close + 0.9));
}
