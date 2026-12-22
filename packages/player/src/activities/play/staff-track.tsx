"use client";

import { type PlayScorePart } from "@zoonk/core/library/instruments/play-score-contract";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { notationEngine } from "../notation-player/notation-engine";
import { type PlaySnapshot } from "./play-context";
import { partSequence, stepBeats } from "./play-sequence";
import { type StepState, stepStates } from "./step-state";
import { Track } from "./track";
import { TrackMarks } from "./track-marks";

const SCALE = 1.5;
const BAR_WIDTH = 150;
const CLEF_WIDTH = 90;
const HEIGHT = 128;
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

function useStaff(part: PlayScorePart) {
  const canvas = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState<Drawn>({ end: 0, notes: [] });
  const abcjs = notationEngine.useModule({ wait: true });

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
      scale: SCALE,
      staffwidth: CLEF_WIDTH + barsOf(part) * part.times * BAR_WIDTH,
    });

    const from = host.getBoundingClientRect().left;

    const notes = [...host.querySelectorAll<SVGElement>(".abcjs-note, .abcjs-rest")].map(
      (element) => {
        const box = element.getBoundingClientRect();
        return { element, x: box.left - from + box.width / 2 };
      },
    );

    setDrawn({ end: host.scrollWidth, notes });
  }, [abcjs, part]);

  return { canvas, drawn };
}

export function StaffTrack({
  part,
  snapshot: { marks, part: index, stage, step, timeline },
  width,
}: {
  part: PlayScorePart;
  snapshot: PlaySnapshot;
  width: number;
}) {
  const { canvas, drawn } = useStaff(part);
  const steps = useMemo(() => partSequence(part), [part]);

  const layout = useMemo(
    () => ({ beats: stepBeats(steps), xs: [...drawn.notes.map((note) => note.x), drawn.end] }),
    [drawn, steps],
  );

  const states = stepStates({ count: steps.length, marks: marks[index] ?? [], timeline });

  useLayoutEffect(() => {
    drawn.notes.forEach(({ element }, place) => {
      const state = states[place];
      const ink = state && state !== "hidden" ? INK[state] : "text-muted-foreground/60";
      element.classList.remove(...Object.values(INK));
      element.classList.add(ink);
    });
  }, [drawn, states]);

  return (
    <Track
      className="h-38"
      isPaused={stage === "paused"}
      layout={layout}
      step={step}
      timeline={timeline}
      width={width}
    >
      <TrackMarks states={states} xs={layout.xs} />
      <div ref={canvas} style={{ height: HEIGHT, marginTop: MARK_ROOM }} />
    </Track>
  );
}
