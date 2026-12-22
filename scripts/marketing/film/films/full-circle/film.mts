/**
 * Full circle: one circle never moves while the world changes around it, from a cup of coffee to a
 * lesson, and the app turns out to be one of the things it can be.
 */
import { type Film, type Shot } from "../../stage.mts";
import { app } from "./scenes/app.mts";
import { ending } from "./scenes/ending.mts";
import { cover, object, quarter, run } from "./scenes/objects.mts";
import { BPM } from "./scenes/scene.mts";

/* oxlint-disable no-magic-numbers -- A film is staged in pixels, degrees and beats. */
const HALF = 0.5;

/** "Everything you've ever wanted to learn is right in front of you." */
const sentence: Shot[] = [
  object("latte", 2, "everything"),
  object("astrolabe", 2, "ever"),
  object("eye", 2, "wanted"),
  object("compass", 2, "learn"),
  object("orange", 1, "right"),
  object("clock", 1, "right"),
  object("petri", 1, "right"),
  object("moon", 1, "right"),
  object("window", HALF, "front"),
  object("sun", HALF, "front"),
  object("watch", HALF, "front"),
  object("glass", HALF, "front"),
  object("earth", 2, "front"),
  app({
    beats: 3,
    name: "app",
    pull: [0.4, 1.6],
    rest: { tall: { scale: 2.9, x: 18, y: 880 }, wide: { scale: 2.9, x: 850, y: 38 } },
    screens: [[0, "earth"]],
    table: "navy",
    word: "phone",
    wordAt: 1.4,
    wordFoot: 840,
  }),
];

/** The goal box after each key, about a letter a frame. */
const typed = Array.from({ length: 15 }, (_, key) => [key * 0.1, `goal-${key}`] as const);

const how: Shot[] = [
  app({
    beats: 3,
    name: "goal",
    rest: { tall: { scale: 2.85, x: 27, y: 1000 }, wide: { scale: 2.95, x: 826, y: 280 } },
    screens: typed,
    table: "rust",
    word: "goal",
    wordFoot: 960,
  }),
  app({
    beats: 3,
    name: "plan",
    pull: [0.2, 1.2],
    screens: [[0, "plan"]],
    table: "rust",
    word: "plan",
    wordAt: 1,
  }),
];

/** Each object becomes its lesson. */
const pairs: Shot[] = [
  object("record", 2, "record"),
  app({
    beats: 5,
    name: "chord",
    pull: [0.8, 2],
    rest: { tall: { scale: 2.85, x: 27, y: 950 }, wide: { scale: 3.05, x: 816, y: 66 } },
    // The other two notes, from the one the shot opens on.
    rings: [
      { at: 0 },
      { at: 2 },
      { at: 2, radius: 11.1, x: 63.5, y: -73.3 },
      { at: 2, x: 168.7 },
      { at: 3, x: 168.7 },
      { at: 3.5, radius: 11.1, x: 63.5, y: -73.3 },
      { at: 4 },
    ],
    screens: [[0, "chord"]],
    table: "walnut",
    word: "chord",
    wordAt: 2,
    wordFoot: 910,
  }),
  quarter,
  app({
    beats: 5,
    name: "exam",
    pull: [0.5, 1.6],
    rest: { tall: { scale: 2.15, x: 153, y: 690 } },
    screens: [
      [0, "exam-0"],
      [0.4, "exam-1"],
      [3.5, "exam-2"],
    ],
    table: "gingham",
    word: "exam",
    wordAt: 2,
  }),
  object("athena", 2, "coin", "coin"),
  app({
    // What each one says shows up as it's said.
    arrive: [
      [134, 183, 2],
      [184, 218, 3.8],
      [220, 272, 9],
    ],
    beats: 7,
    name: "call",
    pull: [0.8, 2],
    rest: { tall: { scale: 2.37, x: 113, y: 690 }, wide: { scale: 2.8, x: 868, y: -40 } },
    rings: [0.35, 0.9, 1.45, 2, 2.55, 3.1].map((at) => ({ at })),
    screens: [
      [0, "call-quiet"],
      [2, "call"],
    ],
    table: "green",
    word: "price",
    wordAt: 2,
  }),
];

/** @lintignore The renderer imports the film it's asked for. */
export const film: Film = {
  bpm: BPM,
  fps: 24,
  paper: false,
  shots: [...sentence, ...how, ...pairs, run, ending],
  stills: [cover],
};
