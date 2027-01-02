import { type PracticeMood } from "@zoonk/core/practice/practice-person";

/** How somebody looked as a practice ended, for a copy of it that keeps only how it did. */
export const ENDED = {
  agreed: "warm",
  fedUp: "gone",
  outOfTime: "leaving",
  personLeft: "listening",
} as const satisfies Readonly<Record<string, PracticeMood>>;
