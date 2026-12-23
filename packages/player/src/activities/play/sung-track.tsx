"use client";

import {
  type PlayScorePart,
  type PlayScoreStep,
} from "@zoonk/core/library/instruments/play-score-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { type PlaySnapshot } from "./play-context";
import { partSequence, stepBeats } from "./play-sequence";
import { type StepState, stepStates } from "./step-state";
import { readTextScale } from "./text-scale";
import { Track, lineAt, restingOffset } from "./track";
import { useStepName } from "./use-step-name";

const OCTAVE = 12;
const SHORTEST = 96;
const BAR_HEIGHT = 40;
const DOT = 22;
const GAP = 4;
/** Room above the highest note and under the lowest, to see how far off a voice is. */
const ROOM_SEMITONES = 3;
const FEWEST_SEMITONES = 12;

const BAR_CLASS: Record<StepState, string> = {
  ahead: "bg-muted text-foreground",
  along: "bg-surface-3 text-muted-foreground",
  heard: "bg-success/15 text-success-text",
  helped: "border-muted-foreground/60 text-muted-foreground border-2 border-dashed",
  missed: "border-muted-foreground/60 text-muted-foreground border-2 border-dashed",
  now: "bg-selected-tint ring-foreground text-foreground forced-fill ring-2 ring-inset",
  rest: "",
};

/** Help lights up the note to sing, whose bar keeps its ink in the dark and stays pale under it with more contrast. */
const HINT_BAR_CLASS = "bg-warning contrast-more:bg-amber-300 text-neutral-950";

function midisOf(steps: readonly PlayScoreStep[]): number[] {
  return steps.flatMap((step) => (step.kind === "note" ? [step.midi] : []));
}

/** Any octave counts, so a low voice meets the same line as a high one. */
function nearestOctave(midi: number, target: number): number {
  return midi - OCTAVE * Math.round((midi - target) / OCTAVE);
}

/** The notes to sing as steps up and down, and the learner's own voice as a dot that meets them. */
export function SungTrack({
  part,
  readPitch,
  snapshot,
  width,
}: {
  part: PlayScorePart;
  readPitch: () => number | null;
  snapshot: PlaySnapshot;
  width: number;
}) {
  const { hint, isAlong, isSounding, stage, step, timeline, transpose } = snapshot;
  const nameOf = useStepName(part);
  const dot = useRef<HTMLSpanElement>(null);
  const steps = useMemo(() => partSequence(part), [part]);

  const layout = useMemo(() => {
    const beats = stepBeats(steps);
    const unit = (SHORTEST * readTextScale()) / Math.min(1, ...steps.map((item) => item.beats));
    return { beats, xs: beats.map((beat) => beat * unit) };
  }, [steps]);

  const midis = midisOf(steps);
  const lowest = Math.min(...midis);
  const span = Math.max(FEWEST_SEMITONES, Math.max(...midis) - lowest + ROOM_SEMITONES * 2);
  const highest = lowest - ROOM_SEMITONES + span;
  const topOf = (midi: number) => Math.max(0, Math.min(1, (highest - midi) / span)) * 100;
  const current = steps[step];
  const target = current?.kind === "note" ? current.midi : lowest;
  const states = stepStates({ snapshot, steps });

  const isListening = stage === "playing" && !isAlong && !isSounding;

  const x = timeline
    ? lineAt(width)
    : restingOffset({ layout, step, width }) + (layout.xs[step] ?? 0) + SHORTEST / 2;

  useEffect(() => {
    let request = 0;

    function draw() {
      const sung = isListening ? readPitch() : null;

      if (dot.current) {
        dot.current.style.opacity = sung === null ? "0" : "1";

        if (sung !== null) {
          const midi = nearestOctave(sung - (transpose ?? 0), target);
          const share = Math.max(0, Math.min(1, (highest - midi) / span));
          dot.current.style.top = `${share * 100}%`;
        }
      }

      request = requestAnimationFrame(draw);
    }

    draw();
    return () => cancelAnimationFrame(request);
  }, [highest, isListening, readPitch, span, target, transpose]);

  return (
    <div className="relative h-full min-h-48 w-full" data-slot="sung-track">
      <Track
        className="h-full"
        isPaused={stage === "paused"}
        layout={layout}
        step={step}
        timeline={timeline}
        width={width}
      >
        {steps.map((item, place) => {
          const state = states[place] ?? "ahead";
          const from = layout.xs[place] ?? 0;

          return state === "hidden" || item.kind !== "note" ? null : (
            <span
              className={cn(
                "absolute flex -translate-y-1/2 items-center justify-center rounded-xl text-lg font-semibold",
                BAR_CLASS[state],
                hint && state === "now" && HINT_BAR_CLASS,
              )}
              // oxlint-disable-next-line react/no-array-index-key -- A step is its place in the part.
              key={place}
              style={{
                height: BAR_HEIGHT,
                left: from + GAP / 2,
                top: `${topOf(item.midi)}%`,
                width: (layout.xs[place + 1] ?? from) - from - GAP,
              }}
            >
              {state === "heard" ? <CheckIcon className="size-5" /> : nameOf(item)}
            </span>
          );
        })}
      </Track>

      <span
        aria-hidden="true"
        className="bg-foreground ring-background pointer-events-none absolute -translate-1/2 rounded-full opacity-0 ring-4"
        ref={dot}
        style={{ height: DOT, left: x, width: DOT }}
      />
    </div>
  );
}
