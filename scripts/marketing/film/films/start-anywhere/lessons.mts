/* oxlint-disable no-magic-numbers -- A film is staged in pixels, beats and light. */
/** The three lessons that open inside stars. Everything is placed in the app's own pixels from the window's center. */
import { type Lang, type Layer, type Moment } from "../../stage.mts";
import { clamp, mix, ramp } from "../../start-anywhere/camera.mts";
import { type Lens, type Spot, panel, piece } from "../../start-anywhere/lens.mts";
import { BEATS } from "./beats.mts";
import { SLIDE, SWING } from "./moves.mts";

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
const GROWN = 1.35;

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
  const y = top + (1 - ramp(now.beat, at, at + 0.4)) * 190;

  return [
    put.block("bar", { height: 460, width: 900, x: -450, y }, RIGHT),
    put.block("bar-line", { height: 2.5, width: 900, x: -450, y }, LINE),
    put.show({ height: 20 * GROWN, id: "verdict", name, width: 328 * GROWN, x: -160, y: y + 17 }),
  ];
}

/** Which picture of the scale shows: still, or part of the way through its swing. */
function swing(beat: number) {
  const [tip, level] = BEATS.scale.taps;
  const step = (from: number) => Math.min(SWING.steps, Math.floor((beat - from) * SWING.steps));

  if (beat >= BEATS.scale.split) {
    return "scale-solved";
  }

  if (beat >= level) {
    return `scale-level-${step(level)}`;
  }

  return beat >= tip ? `scale-tip-${step(tip)}` : "scale-start";
}

/** The app's window is a little wider than its pictures. */
const SIZE = [2.85, 2.6] as const;

const scale: Lesson = {
  ...BEATS.scale,
  layers(now, lens) {
    const { beat, lang, pick } = now;
    const size = pick(...SIZE);
    const put = set(now, lens, size);
    const [tip, level] = BEATS.scale.taps;

    const controls = () => {
      if (beat >= BEATS.scale.split) {
        return [];
      }

      if (beat < level + 0.7) {
        const keys = beat < level ? "keys-tip" : "keys-level";
        const name = beat < tip ? "keys-start" : keys;
        return [put.show({ height: 67, id: "keys", name, width: 296, x: -148, y: 116 })];
      }

      const [width, height] = { en: [279, 45] as const, pt: [296, 59] as const }[lang];
      return [put.show({ height, id: "split", name: "split", width, x: width / -2, y: 120 })];
    };

    return [
      put.back(APP),
      put.show({
        height: 54,
        id: "scale-title",
        name: "scale-title",
        width: 328,
        x: -164,
        y: -172,
      }),
      put.block("scale-card", { height: 300, width: 328, x: -164, y: -110 }, CARD, 18),
      put.show({ height: 217, id: "scale", name: swing(beat), width: 308, x: -154, y: -106 }),
      ...controls(),
      ...verdict(now, lens, { at: BEATS.scale.right, name: "scale-verdict", size, top: 116 }),
    ];
  },
  rest: { x: 38, y: 172 },
  size: SIZE,
  touches: () => [
    { at: BEATS.scale.taps[0], x: -26, y: 172 },
    { at: BEATS.scale.taps[1], x: 128, y: 172 },
    { at: BEATS.scale.split, x: 112, y: 150 },
  ],
};

/** Where each word of the reply sits in the bank, measured on the captures. */
const BANK = {
  en: [
    [26, 26],
    [41, 78],
    [271, 26],
    [114, 26],
    [184, 78],
    [118, 78],
  ],
  pt: [
    [254, 78],
    [199, 78],
    [43, 78],
    [259, 26],
    [48, 26],
    [128, 78],
  ],
} as const;

/** Heights of the driver's line and of the answer, with the words it has so far. */
const TALK = {
  en: { answer: [73, 73, 73, 73, 73, 118, 118], bank: 74, say: -66, who: 101 },
  pt: { answer: [72, 72, 72, 72, 72, 117, 117], bank: 82, say: -50, who: 123 },
} as const;

const TALK_TOP = -176;

const talk: Lesson = {
  ...BEATS.talk,
  layers(now, lens) {
    const { beat, lang, pick } = now;
    const size = pick(...SIZE);
    const put = set(now, lens, size);
    const step = passed(beat, BEATS.talk.taps[lang]);
    const right = beat >= BEATS.talk.right;
    const { answer, bank, say, who } = TALK[lang];
    const wide = { width: 336, x: -168 };

    return [
      put.back(APP),
      put.show({ ...wide, height: who, id: "who", name: "who", y: TALK_TOP }),
      put.show({
        ...wide,
        height: answer[step] ?? 0,
        id: "say",
        name: right ? "say-right" : `say-${step}`,
        y: say,
      }),
      put.show({ ...wide, height: 104, id: "bank", name: `bank-${step}`, y: bank }),
      ...verdict(now, lens, {
        at: BEATS.talk.right,
        name: "talk-verdict",
        size,
        top: say + (answer.at(-1) ?? 0) - 6,
      }),
    ];
  },
  rest: { x: 146, y: -10 },
  size: SIZE,
  touches: (lang) => [
    ...BANK[lang].map(([x, y], index) => ({
      at: BEATS.talk.taps[lang][index] ?? 0,
      x: x - 168 + 13,
      y: TALK[lang].bank + y + 14,
    })),
    // Out of the way of what the app says next.
    { at: BEATS.talk.right + 0.2, x: 146, y: -70 },
  ],
};

const EXAM_TITLE = { en: { height: 54, y: -178 }, pt: { height: 27, y: -152 } } as const;

/** The angle under the finger, in degrees: past the best one, then back to it. */
export function angleAt(beat: number) {
  const [from, to] = BEATS.exam.slide;
  const part = clamp((beat - from) / (to - from));

  return part < 0.58
    ? mix(SLIDE.from, SLIDE.past, ramp(part, 0, 0.58))
    : mix(SLIDE.past, SLIDE.best, ramp(part, 0.62, 1));
}

/** The slider's thumb, in the app's own pixels from the window's center. */
const thumb = (degrees: number) => ({ x: -104 + (degrees * 238) / 90, y: 156 });

const exam: Lesson = {
  ...BEATS.exam,
  layers(now, lens) {
    const { beat, lang, pick } = now;
    const size = pick(...SIZE);
    const put = set(now, lens, size);

    return [
      put.back(APP),
      put.show({ ...EXAM_TITLE[lang], id: "arc-title", name: "arc-title", width: 328, x: -164 }),
      put.block("arc-card", { height: 302, width: 328, x: -164, y: -114 }, CARD, 18),
      put.show({
        height: 288,
        id: "arc",
        name: `arc-${Math.round(angleAt(beat))}`,
        width: 304,
        x: -152,
        y: -106,
      }),
      ...verdict(now, lens, { at: BEATS.exam.right, name: "arc-verdict", size, top: 116 }),
    ];
  },
  rest: thumb(SLIDE.from),
  size: SIZE,
  touches() {
    const [from, to] = BEATS.exam.slide;
    const count = 60;

    return Array.from({ length: count + 1 }, (_, index) => {
      const at = mix(from, to, index / count);
      return { at, ...thumb(angleAt(at)) };
    });
  },
};

export const LESSONS = { exam, scale, talk } as const;

/** How open a lesson's window is. */
export function opened({ close, open }: Lesson, beat: number) {
  const part = clamp((beat - open) / 1.5);
  return (1 - (1 - part) ** 4) * (1 - ramp(beat, close, close + 0.9));
}
