"use client";

import { type PlayScorePart } from "@zoonk/core/library/instruments/play-score-contract";
import { useMemo } from "react";
import { type PlaySnapshot } from "./play-context";
import { partSequence, stepBeats } from "./play-sequence";
import { StepChip } from "./step-chip";
import { stepStates } from "./step-state";
import { readTextScale } from "./text-scale";
import { Track } from "./track";
import { useStepName } from "./use-step-name";

const NARROWEST = 60;
const WIDEST = 128;
const GAP = 6;

/** The shortest step still fits its name, and a short part fills the row. */
function beatWidth({ beats, width }: { beats: readonly number[]; width: number }): number {
  const shortest = Math.min(...beats);
  const total = beats.reduce((sum, beat) => sum + beat, 0);
  const scale = readTextScale();

  return Math.max(
    (NARROWEST * scale) / shortest,
    Math.min((WIDEST * scale) / shortest, width / total),
  );
}

export function BlockTrack({
  part,
  snapshot: { marks, part: index, stage, step, timeline },
  width,
}: {
  part: PlayScorePart;
  snapshot: PlaySnapshot;
  width: number;
}) {
  const nameOf = useStepName(part);
  const steps = useMemo(() => partSequence(part), [part]);

  const layout = useMemo(() => {
    const beats = stepBeats(steps);
    const unit = beatWidth({ beats: steps.map((item) => item.beats), width });
    return { beats, xs: beats.map((beat) => beat * unit) };
  }, [steps, width]);

  const states = stepStates({ count: steps.length, marks: marks[index] ?? [], timeline });

  return (
    <Track
      className="h-20 lg:h-22"
      isPaused={stage === "paused"}
      layout={layout}
      step={step}
      timeline={timeline}
      width={width}
    >
      {steps.map((item, place) => {
        const state = states[place] ?? "ahead";
        const x = layout.xs[place] ?? 0;

        return state === "hidden" || item.kind === "rest" ? null : (
          <StepChip
            className="absolute inset-y-3 text-xl"
            // oxlint-disable-next-line react/no-array-index-key -- A step is its place in the part.
            key={place}
            name={nameOf(item)}
            state={state}
            style={{ left: x + GAP / 2, width: (layout.xs[place + 1] ?? x) - x - GAP }}
          />
        );
      })}
    </Track>
  );
}
