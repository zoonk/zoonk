import {
  type PlayScorePart,
  type PlayScoreStep,
} from "@zoonk/core/library/instruments/play-score-contract";

export type SoundedStep = Exclude<PlayScoreStep, { kind: "rest" }>;

export function isSounded(step: PlayScoreStep): step is SoundedStep {
  return step.kind !== "rest";
}

/** A part's steps in the order they're played, its repeats included. */
export function partSequence({
  steps,
  times,
}: Pick<PlayScorePart, "steps" | "times">): PlayScoreStep[] {
  return Array.from({ length: times }, () => steps).flat();
}

/** The step to show for `from`: a rest shows the sound after it, for the hands to get there in time. */
export function shownStepIndex(steps: readonly PlayScoreStep[], from: number): number {
  const next = steps.findIndex((step, index) => index >= from && isSounded(step));
  return next === -1 ? steps.findLastIndex((step) => isSounded(step)) : next;
}

/** The beat each step starts on, and the one the last ends on. */
export function stepBeats(steps: readonly Pick<PlayScoreStep, "beats">[]): number[] {
  const starts = [0];

  for (const { beats } of steps) {
    starts.push((starts.at(-1) ?? 0) + beats);
  }

  return starts;
}

/** What a step sounds, moved to the singer's own key. */
export function stepMidis(step: PlayScoreStep, transpose = 0): number[] {
  if (step.kind === "rest") {
    return [];
  }

  return (step.kind === "note" ? [step.midi] : step.midis).map((midi) => midi + transpose);
}

/** Whether two steps ask for the same thing, however long each lasts. */
export function isSameStep(first: PlayScoreStep, second: PlayScoreStep): boolean {
  return JSON.stringify({ ...first, beats: 0 }) === JSON.stringify({ ...second, beats: 0 });
}
