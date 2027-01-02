import { type FocusTiming, pauseTiming } from "../../player/contracts/completion-duration";
import { type LessonClockInput } from "../lesson-clock-contract";

/** Null for a stale, replayed or superseded transition, which changes nothing. */
export function moveClock({
  timing,
  input,
}: {
  timing: FocusTiming | null;
  input: LessonClockInput;
}) {
  const clock = timing?.clock;

  if (
    !timing ||
    !clock ||
    clock.id !== input.clockId ||
    clock.runId !== input.runId ||
    input.sequence <= clock.sequence
  ) {
    return null;
  }

  const now = new Date();

  return {
    ...pauseTiming({ lesson: true, now, timing }),
    activeAt: input.state === "running" ? now.toISOString() : null,
    clock: { ...clock, sequence: input.sequence },
  };
}
