import { type Cut, type Moment } from "../../stage.mts";
import { STARS } from "./map.mts";

export const ORDER = ["scale", "talk", "exam"] as const;
export const HOMES = { exam: STARS.exam, scale: STARS.first, talk: STARS.talk } as const;

export const cutOf = ({ pick }: Moment) => pick<Cut>("wide", "tall");

export const DOT = { tall: { x: 150, y: 560 }, wide: { x: 214, y: 300 } } as const;

export const STOP = {
  tall: { en: { x: 905, y: 846 }, pt: { x: 930, y: 846 } },
  wide: { en: { x: 1660, y: 560 }, pt: { x: 1550, y: 610 } },
} as const;

export const WINDOW = {
  tall: { eye: { x: 0, y: 1052 }, from: -90, radius: 1600, x: 540, y: 963 },
  wide: { eye: { x: 0, y: 0 }, from: 180, radius: 800, x: 1330, y: 540 },
} as const;

export const PRESS = { tall: { x: 540, y: 990 }, wide: { x: 960, y: 800 } } as const;

export const CARD = {
  tall: { top: 90, width: 700, x: 262, y: 440 },
  wide: { top: 0, width: 716, x: 1168, y: 44 },
} as const;
