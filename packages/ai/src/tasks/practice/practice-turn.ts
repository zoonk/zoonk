import { type PracticeMiss } from "./practice-marks";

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

export type PracticeReveal = "all" | "none" | "part";

export type PracticeTurn = {
  misses?: PracticeMiss;
  mood: PracticeMoodName;
  reason: PracticeReason;
  reveal: PracticeReveal;
};
