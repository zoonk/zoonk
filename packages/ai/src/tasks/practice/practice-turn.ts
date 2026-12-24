import { type PracticeMiss } from "./practice-marks";

/** Why the other person takes a line the way they do. Core's rules pick one; the model only words it. */
export const PRACTICE_REASONS = [
  "agrees",
  "answers",
  "apology",
  "circles",
  "doubts",
  "emptyApology",
  "excuse",
  "hangsUp",
  "holdsBack",
  "idle",
  "limitAsked",
  "outOfTime",
  "pleading",
  "reluctant",
  "repeated",
  "rude",
  "silence",
  "sore",
  "unfit",
  "untrue",
] as const;

export type PracticeReason = (typeof PRACTICE_REASONS)[number];

export const PRACTICE_MOODS = ["gone", "leaving", "angry", "annoyed", "listening", "warm"] as const;
export type PracticeMoodName = (typeof PRACTICE_MOODS)[number];

/** How much of what they hide they may say now. */
export type PracticeReveal = "all" | "none" | "part";

export type PracticeTurn = {
  /** For `unfit`: what's wrong with the offer. */
  misses?: PracticeMiss;
  mood: PracticeMoodName;
  reason: PracticeReason;
  reveal: PracticeReveal;
};
