/* oxlint-disable no-magic-numbers -- A film is staged in pixels, beats and light. */
/** Where the big things stand in each shape. */
import { type Cut, type Moment } from "../../stage.mts";
import { STARS } from "./map.mts";

export const ORDER = ["scale", "talk", "exam"] as const;
export const HOMES = { exam: STARS.exam, scale: STARS.first, talk: STARS.talk } as const;

export const cutOf = ({ pick }: Moment) => pick<Cut>("wide", "tall");

/** Where the learner's dot starts, and where it ends: the full stop of the last line. */
export const DOT = { tall: { x: 140, y: 600 }, wide: { x: 330, y: 540 } } as const;

export const STOP = {
  tall: { en: { x: 905, y: 846 }, pt: { x: 930, y: 846 } },
  wide: { en: { x: 1660, y: 560 }, pt: { x: 1550, y: 610 } },
} as const;

export const WINDOW = {
  tall: { radius: 520, x: 540, y: 930 },
  wide: { radius: 600, x: 1326, y: 540 },
} as const;

export const PRESS = { tall: { x: 540, y: 990 }, wide: { x: 960, y: 800 } } as const;

/** Where the plan's card stands, and its button. */
export const CARD = {
  tall: { width: 610, x: 346, y: 432 },
  wide: { width: 716, x: 1168, y: 44 },
} as const;
