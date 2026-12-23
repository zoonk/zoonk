import { type PlayScoreStep } from "@zoonk/core/library/instruments/play-score-contract";
import { isSameStep } from "./play-sequence";

/** A bowed, blown or sung note swells as it's held, and each swell sounds like a new one. */
const SWELL_MS = 300;

/** Tells a sound asked for twice from one that's held. */
export function createRepeatGuard() {
  let last: { at: number; step: PlayScoreStep } | null = null;

  return {
    finish({
      at,
      outcome,
      step,
    }: {
      at: number;
      outcome: "heard" | "helped";
      step: PlayScoreStep;
    }) {
      last = outcome === "heard" ? { at, step } : null;
    },
    /** When a sound must begin to count for `step`. */
    notBefore: (step: PlayScoreStep): number =>
      last && isSameStep(last.step, step) ? last.at + SWELL_MS : 0,
  };
}
