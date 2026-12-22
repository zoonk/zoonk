"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useEffect, useRef } from "react";
import { useReducedMotion } from "../_utils/use-reduced-motion";
import { type PlayTimeline } from "./play-timeline";

/** How far from the start of the strip the learner plays: room for what just passed, more for what comes. */
const LINE_SHARE = 0.28;
/** Waiting, the strip moves only once its step nears the middle, so a staff keeps its clef at first. */
const WAITING_SHARE = 0.42;
const LEAD_PX = 64;
const PULSE = 0.6;

export type TrackLayout = {
  /** The beat each step starts on, and the last one's end. */
  beats: readonly number[];
  /** Where each of those beats sits, in pixels. */
  xs: readonly number[];
};

/** Where the line that marks now stands. */
export function lineAt(width: number): number {
  return Math.round(width * LINE_SHARE);
}

/** Before the first step the count comes in at the same pace. */
function placeOf(beat: number, { beats, xs }: TrackLayout): number {
  const step = Math.min(
    Math.max(
      0,
      beats.findLastIndex((start) => start <= beat),
    ),
    beats.length - 2,
  );

  const from = beats[step] ?? 0;
  const x = xs[step] ?? 0;

  if (beat < from) {
    return x + (beat - from) * LEAD_PX;
  }

  const length = (beats[step + 1] ?? from + 1) - from;
  return x + ((beat - from) / length) * ((xs[step + 1] ?? x) - x);
}

/** Where the strip sits while a step waits. */
export function restingOffset({
  layout,
  step,
  width,
}: {
  layout: TrackLayout;
  step: number;
  width: number;
}): number {
  const total = layout.xs.at(-1) ?? 0;

  if (total <= width) {
    return (width - total) / 2;
  }

  return Math.min(0, Math.max(width - total, width * WAITING_SHARE - (layout.xs[step] ?? 0)));
}

/** Follows the clock outside React's render, so a slow phone still moves it evenly. */
function useTimedTrack({
  layout,
  timeline,
  width,
}: {
  layout: TrackLayout;
  timeline: PlayTimeline | null;
  width: number;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const isStill = useReducedMotion();

  useEffect(() => {
    if (!timeline) {
      return;
    }

    const startsAt = timeline.starts[timeline.from] ?? 0;
    let request = 0;

    function draw() {
      if (!timeline) {
        return;
      }

      const played = (performance.now() - startsAt) / timeline.beatMs;
      const beat = (layout.beats[timeline.from] ?? 0) + (isStill ? Math.floor(played) : played);

      if (strip.current) {
        strip.current.style.translate = `${lineAt(width) - placeOf(beat, layout)}px`;
      }

      if (line.current && !isStill) {
        const pulse = 1 + PULSE * (1 - (((played % 1) + 1) % 1));
        line.current.style.scale = `${pulse} 1`;
      }

      request = requestAnimationFrame(draw);
    }

    draw();
    return () => cancelAnimationFrame(request);
  }, [isStill, layout, timeline, width]);

  return { line, strip };
}

function CountIn({
  isOver,
  layout,
  timeline,
}: {
  isOver: boolean;
  layout: TrackLayout;
  timeline: PlayTimeline;
}) {
  const startsAt = timeline.starts[timeline.from] ?? 0;

  return timeline.clicks.map((click) => {
    const beat = (layout.beats[timeline.from] ?? 0) + (click - startsAt) / timeline.beatMs;
    const start = layout.xs[timeline.from] ?? 0;
    const x = start + (beat - (layout.beats[timeline.from] ?? 0)) * LEAD_PX;

    return (
      <span
        className={cn(
          "bg-foreground absolute size-4 -translate-1/2 rounded-full",
          isOver ? "top-3" : "top-1/2",
        )}
        key={click}
        style={{ left: x }}
      />
    );
  });
}

/**
 * What's played and what comes next, in order. It waits under the learner's hands, or runs under a
 * line that marks now when the part keeps time.
 */
export function Track({
  children,
  className,
  countsOver = false,
  isPaused = false,
  layout,
  step,
  timeline,
  width,
}: {
  children: React.ReactNode;
  className?: string;
  /** Counts in over written music, whose clef sits where the count would run. */
  countsOver?: boolean;
  isPaused?: boolean;
  layout: TrackLayout;
  step: number;
  timeline: PlayTimeline | null;
  width: number;
}) {
  const { line, strip } = useTimedTrack({ layout, timeline, width });
  const isWaiting = timeline === null;

  return (
    <div
      aria-hidden="true"
      className={cn("relative isolate w-full overflow-hidden select-none", className)}
      data-slot="play-track"
      dir="ltr"
    >
      <div
        className={cn(
          "absolute inset-y-0 left-0",
          isWaiting &&
            "duration-(--transition-duration-base) ease-out motion-safe:transition-[translate]",
          isPaused && "opacity-50",
        )}
        ref={strip}
        style={
          isWaiting
            ? { translate: `${restingOffset({ layout, step, width })}px`, width: layout.xs.at(-1) }
            : { width: layout.xs.at(-1) }
        }
      >
        {timeline && <CountIn isOver={countsOver} layout={layout} timeline={timeline} />}
        {children}
      </div>

      {!isWaiting && (
        <span
          className="bg-foreground absolute inset-y-0 -z-10 w-1 -translate-x-1/2 rounded-full"
          ref={line}
          style={{ left: lineAt(width) }}
        />
      )}
    </div>
  );
}
