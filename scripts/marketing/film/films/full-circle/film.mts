/**
 * Full circle: one circle never moves while the world changes around it, from a cup of coffee to a
 * lesson, and the app turns out to be one of the things it can be.
 */
import { type Film, type Shot } from "../../stage.mts";
import { RIGHT, app } from "./scenes/app.mts";
import { ending } from "./scenes/ending.mts";
import { object, quarter } from "./scenes/objects.mts";
import { BPM } from "./scenes/scene.mts";

/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
const HALF = 0.5;

/** The lesson's three notes and the call's microphone, on the screen. */
const KEY = {
  high: { radius: 14, x: 221.8, y: 404.5 },
  low: { radius: 14, x: 53.1, y: 404.5 },
  middle: { radius: 11.1, x: 116.6, y: 331.2 },
};

const MICROPHONE = { radius: 16, x: 32, y: 595 };

/** "Everything you've ever wanted to learn is right in front of you." */
const sentence: Shot[] = [
  object("coffee", 2, "coffee"),
  object("record", 2, "ever"),
  object("eye", 2, "wanted"),
  object("pizza", 2, "learn"),
  object("clock", 1, "right"),
  object("coin", 1, "right"),
  object("orange", 1, "right"),
  object("moon", 1, "right"),
  object("wheel", HALF, "front"),
  object("plate", HALF, "front"),
  object("latte", HALF, "front"),
  object("clock", HALF, "front", "clock2"),
  object("earth", 2, "front"),
  app({
    beats: 4,
    name: "app",
    screens: [[0, "earth"]],
    table: "wood",
    word: "phone",
    wordAt: 1.5,
  }),
];

const how: Shot[] = [
  app({
    beats: 4,
    name: "goal",
    rest: RIGHT,
    screens: [
      [0, "goal-0"],
      [0.5, "goal-1"],
      [1, "goal-2"],
      [1.5, "goal-3"],
      [2, "goal-4"],
    ],
    table: "red",
    word: "goal",
  }),
  app({
    beats: 4,
    name: "plan",
    pull: [0.25, 1.5],
    rest: RIGHT,
    screens: [[0, "plan"]],
    table: "red",
    word: "plan",
    wordAt: 1.5,
  }),
];

/** Each object becomes its lesson. */
const pairs: Shot[] = [
  object("record", 2, "record", "record2"),
  app({
    beats: 6,
    name: "chord",
    pull: [1, 2.25],
    pulses: [
      { ...KEY.low, at: 0 },
      { ...KEY.low, at: 2 },
      { ...KEY.middle, at: 2 },
      { ...KEY.high, at: 2 },
      { ...KEY.high, at: 3.5 },
      { ...KEY.middle, at: 4 },
      { ...KEY.low, at: 4.5 },
    ],
    rest: { x: 940, y: -130 },
    screens: [[0, "chord"]],
    table: "wood",
    word: "chord",
    wordAt: 2.4,
  }),
  quarter,
  app({
    beats: 6,
    name: "exam",
    pull: [1.25, 2.5],
    rest: RIGHT,
    screens: [
      [0, "exam-0"],
      [1, "exam-1"],
      [4, "exam-2"],
    ],
    table: "wood",
    word: "exam",
    wordAt: 2.5,
  }),
  object("coin", 2, "cents", "coin2"),
  app({
    // What each one says shows up as it's said.
    arrive: [
      [186, 240, 3.75],
      [240, 280, 4.25],
      [280, 330, 7.5],
    ],
    beats: 8,
    name: "call",
    pull: [1.5, 2.75],
    pulses: [0.1, 0.7, 1.3].map((at) => ({ ...MICROPHONE, at })),
    rest: { x: 940, y: 40 },
    screens: [[0, "call"]],
    table: "red",
    word: "talk",
    wordAt: 3,
  }),
];

const burst: Shot[] = (
  ["petri", "moon", "dome", "eye", "plate", "record", "latte", "orange"] as const
).map((name, index) => object(name, HALF, "anything", `burst${index}`));

/** @lintignore The renderer imports the film it's asked for. */
export const film: Film = {
  bpm: BPM,
  fps: 24,
  paper: false,
  shots: [...sentence, ...how, ...pairs, ...burst, ending],
};
