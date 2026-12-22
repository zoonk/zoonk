"use client";

import { type PlayScorePart } from "@zoonk/core/library/instruments/play-score-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useMemo } from "react";
import { type PlaySnapshot } from "./play-context";
import { partSequence, stepBeats } from "./play-sequence";
import { type StepState, stepStates } from "./step-state";
import { readTextScale } from "./text-scale";
import { Track } from "./track";
import { TrackMarks } from "./track-marks";

const ROW = 24;
const PAD = 14;
const MARK_ROOM = 24;
const SHORTEST = 44;
const INSET = 20;

const FRET_CLASS: Record<StepState, string> = {
  ahead: "text-foreground",
  along: "text-muted-foreground",
  heard: "text-success-text",
  helped: "text-muted-foreground",
  missed: "text-muted-foreground",
  now: "bg-foreground text-background forced-fill",
  rest: "",
};

/** One line per string, the thinnest on top, and on it the fret to press: how guitar music is written. */
export function TabTrack({
  part,
  snapshot,
  strings,
  width,
}: {
  part: PlayScorePart;
  snapshot: PlaySnapshot;
  strings: number;
  width: number;
}) {
  const steps = useMemo(() => partSequence(part), [part]);

  const layout = useMemo(() => {
    const beats = stepBeats(steps);
    const unit = (SHORTEST * readTextScale()) / Math.min(1, ...steps.map((item) => item.beats));
    return { beats, xs: beats.map((beat) => beat * unit) };
  }, [steps]);

  const states = stepStates({ snapshot, steps });
  const rowOf = (string: number) => MARK_ROOM + PAD + (strings - 1 - string) * ROW;
  const height = rowOf(0) + PAD;
  const offset = part.pickup ? part.beatsPerBar - part.pickup : 0;
  const bars = layout.beats.filter((beat) => beat > 0 && (beat + offset) % part.beatsPerBar === 0);

  return (
    <div className="relative w-full" style={{ height }}>
      <div aria-hidden="true" className="absolute inset-0">
        {Array.from({ length: strings }, (_, string) => (
          <span
            className="bg-foreground/20 absolute inset-x-0 h-px"
            key={string}
            style={{ top: rowOf(string) }}
          />
        ))}
      </div>

      <Track
        className="h-full"
        isPaused={snapshot.stage === "paused"}
        layout={layout}
        step={snapshot.step}
        timeline={snapshot.timeline}
        width={width}
      >
        {bars.map((beat) => (
          <span
            className="bg-foreground/20 absolute w-px"
            key={beat}
            style={{
              height: (strings - 1) * ROW,
              left: layout.xs[layout.beats.indexOf(beat)],
              top: rowOf(strings - 1),
            }}
          />
        ))}

        <TrackMarks
          inset={INSET}
          isWaiting={snapshot.timeline === null}
          states={states}
          xs={layout.xs}
        />

        {steps.map((item, place) => {
          const state = states[place] ?? "ahead";

          if (state === "hidden" || item.kind === "rest" || item.position.kind !== "frets") {
            return null;
          }

          return item.position.strings.map((press, string) =>
            press ? (
              <span
                className={cn(
                  "bg-background absolute flex h-6 min-w-6 -translate-1/2 items-center justify-center rounded-full px-1 text-lg leading-none font-semibold tabular-nums",
                  FRET_CLASS[state],
                )}
                // oxlint-disable-next-line react/no-array-index-key -- A step and a string are places.
                key={`${place}:${string}`}
                style={{ left: (layout.xs[place] ?? 0) + INSET, top: rowOf(string) }}
              >
                {press.fret}
              </span>
            ) : null,
          );
        })}
      </Track>
    </div>
  );
}
