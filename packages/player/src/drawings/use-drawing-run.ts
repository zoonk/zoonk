"use client";

import { type DrawingBook, type DrawingPlace } from "@zoonk/core/library/drawings/drawing-contract";
import { useEffect, useEffectEvent, useState } from "react";
import { useReducedMotion } from "../activities/_utils/use-reduced-motion";
import { blendShapes } from "./_utils/blend-shapes";
import { playDrawingTone } from "./_utils/drawing-tones";
import { type PaintedShape, getPictureShapes } from "./_utils/painted-shapes";

export type DrawingFrame = DrawingPlace["film"][number];

/**
 * What the drawing goes through, to rest on the last frame's picture. A new `id` plays it, from
 * `from` or from what's on the screen; the first one a drawing gets is already at rest.
 */
export type DrawingRun = { frames: readonly DrawingFrame[]; from?: number; id: string };

function easeInOut(progress: number): number {
  const left = 1 - progress;
  return progress < left ? 2 * progress ** 2 : 1 - 2 * left ** 2;
}

type Shapes = readonly PaintedShape[];

function playFrames({
  frames,
  from,
  onDone,
  onFrame,
  onStart,
}: {
  frames: readonly { ms: number; shapes: Shapes; steady: boolean }[];
  from: Shapes;
  onDone: () => void;
  onFrame: (shapes: Shapes) => void;
  onStart: (index: number) => void;
}): () => void {
  const now = { began: performance.now(), from, index: 0, request: 0 };

  const tick = (time: number) => {
    for (
      let frame = frames[now.index];
      frame && time - now.began >= frame.ms;
      frame = frames[now.index]
    ) {
      now.began += frame.ms;
      now.from = frame.shapes;
      now.index += 1;
      onStart(now.index);
    }

    const frame = frames[now.index];

    if (!frame) {
      onDone();
      return;
    }

    const progress = Math.max(0, (time - now.began) / frame.ms);
    onFrame(blendShapes(now.from, frame.shapes, frame.steady ? progress : easeInOut(progress)));
    now.request = requestAnimationFrame(tick);
  };

  onStart(0);
  now.request = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(now.request);
}

/** How long the drawing takes to follow a touch. */
export const DRAWING_MOVE_MS = 320;

type Motion = {
  /** The run the finger was holding the drawing in as it let go, anew each time. */
  dropped: { runId: string } | null;
  settled: string | null;
  shapes: Shapes;
};

export function useDrawingRun({
  drawing,
  onSettled,
  run,
  soundsEnabled,
}: {
  drawing: DrawingBook;
  onSettled?: (runId: string) => void;
  run: DrawingRun;
  soundsEnabled: boolean;
}): { dropAt: (shapes: Shapes) => void; shapes: Shapes } {
  const reducedMotion = useReducedMotion();
  const endPicture = run.frames.at(-1)?.picture ?? 0;
  const rest = getPictureShapes(drawing, endPicture);

  const [motion, setMotion] = useState<Motion>({ dropped: null, settled: run.id, shapes: rest });

  const isSettled = motion.settled === run.id;

  const play = useEffectEvent((runId: string, dropped: Motion["dropped"]) => {
    const isReturning = dropped?.runId === runId;
    const frames = isReturning ? [{ ms: DRAWING_MOVE_MS, picture: endPicture }] : run.frames;

    return playFrames({
      frames: frames.map(({ ms, picture, steady }: DrawingFrame) => ({
        ms: reducedMotion ? 0 : ms,
        shapes: getPictureShapes(drawing, picture),
        steady: steady === true,
      })),
      from:
        run.from === undefined || isReturning ? motion.shapes : getPictureShapes(drawing, run.from),
      onDone: () => {
        setMotion((last) => ({ ...last, dropped: null, settled: runId, shapes: rest }));
        onSettled?.(runId);
      },
      onFrame: (shapes) => setMotion((last) => ({ ...last, shapes })),
      onStart: (index) => {
        const sound = frames[index]?.sound;

        if (sound && soundsEnabled && !reducedMotion) {
          playDrawingTone(sound);
        }
      },
    });
  });

  useEffect(
    () => (isSettled ? undefined : play(run.id, motion.dropped)),
    [isSettled, motion.dropped, run.id],
  );

  return {
    /** The finger let go here: it moves on to a new run, or back to where this one rests. */
    dropAt: (shapes) => setMotion({ dropped: { runId: run.id }, settled: null, shapes }),
    shapes: isSettled ? rest : motion.shapes,
  };
}
