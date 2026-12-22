import { CheckIcon } from "lucide-react";
import { type StepState } from "./step-state";

/** Over written music: a check for each note heard, an open ring for each one that wasn't, a dot for the one it waits for. */
export function TrackMarks({
  inset = 0,
  isWaiting,
  states,
  xs,
}: {
  inset?: number;
  /** On the beat, the line that runs over the notes marks now. */
  isWaiting: boolean;
  states: readonly (StepState | "hidden")[];
  xs: readonly number[];
}) {
  return states.map((state, step) => {
    const left = (xs[step] ?? 0) + inset;

    if (state === "heard") {
      return (
        <CheckIcon
          className="text-success-text absolute top-0 size-5 -translate-x-1/2"
          // oxlint-disable-next-line react/no-array-index-key -- A step is its place in the part.
          key={step}
          strokeWidth={3}
          style={{ left }}
        />
      );
    }

    if (state === "now" && isWaiting) {
      return (
        <span
          className="bg-foreground absolute top-1 size-3.5 -translate-x-1/2 rounded-full"
          // oxlint-disable-next-line react/no-array-index-key -- A step is its place in the part.
          key={step}
          style={{ left }}
        />
      );
    }

    return state === "missed" || state === "helped" ? (
      <span
        className="border-muted-foreground/60 absolute top-0.5 size-4 -translate-x-1/2 rounded-full border-2 border-dashed"
        // oxlint-disable-next-line react/no-array-index-key -- A step is its place in the part.
        key={step}
        style={{ left }}
      />
    ) : null;
  });
}
