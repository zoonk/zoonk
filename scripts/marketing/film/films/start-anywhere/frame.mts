/* oxlint-disable no-magic-numbers -- A film is staged in pixels, beats and light. */
/** Where the big things stand in each shape. */
import { type Cut, type Moment } from "../../stage.mts";
import { STARS } from "./map.mts";

export const ORDER = ["scale", "talk", "exam"] as const;
export const HOMES = { exam: STARS.exam, scale: STARS.first, talk: STARS.talk } as const;

export const cutOf = ({ pick }: Moment) => pick<Cut>("wide", "tall");

/** Where the learner's dot starts, and where it ends: the full stop of the last line. */
export const DOT = { tall: { x: 150, y: 560 }, wide: { x: 214, y: 300 } } as const;

export const STOP = {
  tall: { en: { x: 905, y: 846 }, pt: { x: 930, y: 846 } },
  wide: { en: { x: 1660, y: 560 }, pt: { x: 1550, y: 610 } },
} as const;

export const WINDOW = {
  // On the vertical cut the circle runs out of three sides of the frame, like a planet under the line.
  tall: { eye: { x: 0, y: 1090 }, from: -90, radius: 1600, x: 540, y: 925 },
  wide: { eye: { x: 0, y: 0 }, from: 180, radius: 800, x: 1330, y: 540 },
} as const;

export const PRESS = { tall: { x: 540, y: 990 }, wide: { x: 960, y: 800 } } as const;

/** Where the plan's card stands, and how much of its top the vertical cut leaves out to be larger. */
export const CARD = {
  tall: { top: 90, width: 700, x: 262, y: 440 },
  wide: { top: 0, width: 716, x: 1168, y: 44 },
} as const;
