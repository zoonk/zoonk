import { type PlayMark } from "@zoonk/core/library/instruments/play-contract";
import { type PlayScoreStep } from "@zoonk/core/library/instruments/play-score-contract";
import { type PlaySnapshot } from "./play-context";
import { shownStepIndex } from "./play-sequence";

export type StepState = PlayMark | "ahead" | "now";

/** What a step of the strip shows: how it went, that it's the one named large, or that it's still to come. */
export function stepStates({
  snapshot: { marks, part, step, timeline },
  steps,
}: {
  snapshot: Pick<PlaySnapshot, "marks" | "part" | "step" | "timeline">;
  steps: readonly PlayScoreStep[];
}): (StepState | "hidden")[] {
  const shown = shownStepIndex(steps, step);

  return steps.map((_, index) => {
    // The count comes in over what was played before Play along took over.
    if (timeline && index < timeline.from) {
      return "hidden";
    }

    return marks[part]?.[index] ?? (index === shown ? "now" : "ahead");
  });
}
