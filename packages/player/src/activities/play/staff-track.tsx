"use client";

import { type PlayScorePart } from "@zoonk/core/library/instruments/play-score-contract";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { notationEngine } from "../notation-player/notation-engine";
import { type PlaySnapshot } from "./play-context";
import { partSequence, stepBeats } from "./play-sequence";
import { type StepState, stepStates } from "./step-state";
import { Track } from "./track";
import { TrackMarks } from "./track-marks";

const SCALE = { narrow: 1.5, wide: 2.1 };
const WIDE = 640;
const BAR_WIDTH = 150;
const CLEF_WIDTH = 90;
/** Before scaling: the staff with a ledger line or two on each side. */
const HEIGHT = 86;
const MARK_ROOM = 24;

const INK: Record<StepState, string> = {
  ahead: "text-foreground",
  along: "text-muted-foreground/60",
  heard: "text-success-text",
  helped: "text-muted-foreground/60",
  missed: "text-muted-foreground/60",
  now: "text-foreground",
  rest: "text-foreground",
};

type Drawn = { end: number; notes: { element: SVGElement; x: number }[] };

function barsOf({ beatsPerBar, steps }: PlayScorePart): number {
  return Math.ceil((stepBeats(steps).at(-1) ?? 0) / beatsPerBar);
}

/** The part as many times as it's played, on one line. */
function repeatAbc(abc: string, times: number): string {
  const bodyAt = abc.lastIndexOf("\n") + 1;
  const body = abc.slice(bodyAt).replace(/ \|\]$/u, "");
  const bars = Array.from({ length: times }, () => body).join(" | ");
  return `${abc.slice(0, bodyAt)}${bars} |]`;
}

function useStaff(part: PlayScorePart, scale: number) {
  const canvas = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState<Drawn>({ end: 0, notes: [] });
  // Waiting for it would suspend the screen, whose cleanup pauses the set under way.
  const abcjs = notationEngine.useModule({ wait: false });

  useLayoutEffect(() => {
    const host = canvas.current;

    if (!host || !abcjs || !part.abc) {
      return;
    }

    abcjs.renderAbc(host, repeatAbc(part.abc, part.times), {
      add_classes: true,
      foregroundColor: "currentColor",
      paddingbottom: 0,
      paddingleft: 0,
      paddingright: 0,
      paddingtop: 0,
      scale,
      staffwidth: CLEF_WIDTH + barsOf(part) * part.times * BAR_WIDTH,
    });

    const from = host.getBoundingClientRect().left;

    const notes = [...host.querySelectorAll<SVGElement>(".abcjs-note, .abcjs-rest")].map(
      (element) => {
        const box = element.getBoundingClientRect();
        return { element, x: box.left - from + box.width / 2 };
      },
    );

    const bars = [...host.querySelectorAll(".abcjs-bar")].map(
      (bar) => bar.getBoundingClientRect().right - from,
    );

    setDrawn({ end: Math.max(0, ...bars), notes });
  }, [abcjs, part, scale]);

  return { canvas, drawn };
}

export function StaffTrack({
  part,
  snapshot,
  width,
}: {
  part: PlayScorePart;
  snapshot: PlaySnapshot;
  width: number;
}) {
  const scale = width < WIDE ? SCALE.narrow : SCALE.wide;
  const height = Math.round(HEIGHT * scale);
  const { canvas, drawn } = useStaff(part, scale);
  const steps = useMemo(() => partSequence(part), [part]);

  const layout = useMemo(
    () => ({ beats: stepBeats(steps), xs: [...drawn.notes.map((note) => note.x), drawn.end] }),
    [drawn, steps],
  );

  const states = stepStates({ snapshot, steps });

  useLayoutEffect(() => {
    drawn.notes.forEach(({ element }, place) => {
      const state = states[place];
      const ink = state && state !== "hidden" ? INK[state] : "text-muted-foreground/60";
      element.classList.remove(...Object.values(INK));
      element.classList.add(ink);
    });
  }, [drawn, states]);

  return (
    <div style={{ height: height + MARK_ROOM }}>
      <Track
        className="h-full"
        isPaused={snapshot.stage === "paused"}
        layout={layout}
        step={snapshot.step}
        timeline={snapshot.timeline}
        width={width}
      >
        {drawn.notes.length > 0 && (
          <TrackMarks isWaiting={snapshot.timeline === null} states={states} xs={layout.xs} />
        )}
        <div ref={canvas} className="w-max" style={{ height, marginTop: MARK_ROOM }} />
      </Track>
    </div>
  );
}
