import { isGrownUp } from "@zoonk/core/schools/places/grown-ups";

/** At this age a child hears a page and reads none of it. */
const LAST_YOUNG_AGE = 7;
/** From here on nobody is asked to pick a character, and the class's week is drawn without any. */
const TEEN = 13;

/** By their grade. Null for one in no class. */
type Age = number | null;

export function isYoung(age: Age): boolean {
  return age !== null && age <= LAST_YOUNG_AGE;
}

export function isTeen(age: Age): boolean {
  return age !== null && age >= TEEN;
}

/** Nothing for a grown-up is worded or drawn for a child. */
export function isAdult(age: Age): boolean {
  return age !== null && isGrownUp({ age });
}
