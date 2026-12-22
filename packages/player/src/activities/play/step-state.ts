import { type PlaySnapshot } from "./play-context";
import { type PlayMark } from "./play-work";

export type StepState = PlayMark | "ahead" | "now";

/** What a step of the strip shows: how it went, that it's next, or that it's still to come. */
export function stepStates({
  count,
  marks,
  timeline,
}: { count: number; marks: readonly PlayMark[] } & Pick<PlaySnapshot, "timeline">): (
  | StepState
  | "hidden"
)[] {
  return Array.from({ length: count }, (_, index) => {
    // The count comes in over what was played before Play along took over.
    if (timeline && index < timeline.from) {
      return "hidden";
    }

    return marks[index] ?? (index === marks.length ? "now" : "ahead");
  });
}
