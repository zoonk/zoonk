export type TidesWords = {
  beach: string;
  earth: string;
  high: string;
  low: string;
  moon: string;
  /** How long after the start each of a day's hours is: "now", then "1 h later". */
  times: readonly string[];
};

export const HALF_DAY = 12;
export const DAY = 24;

/** The hours of a day the beach can be left at, back to where it started. */
export const TIDE_HOURS = Array.from({ length: DAY + 1 }, (_, hour) => hour);

/** The drawing's places: the water before anything pulls it, then one for each hour. */
export const STILL_PLACE = 0;
export const placeOfHour = (hour: number) => hour + 1;
export const hourOfPlace = (place: number) => place - 1;

/** High or low within an hour of each, and nothing to say on the way. */
export function getTide(hour: number): "high" | "low" | null {
  const fromHigh = Math.min(hour % HALF_DAY, HALF_DAY - (hour % HALF_DAY));

  if (fromHigh <= 1) {
    return "high";
  }

  return fromHigh >= HALF_DAY / 2 - 1 ? "low" : null;
}

/** What the visitor did last: `run` counts it, and `place` is where it left the beach. */
export type TidesTry = { place: number; pulls: boolean; run: number };

export const UNTRIED: TidesTry = { place: STILL_PLACE, pulls: false, run: 0 };
