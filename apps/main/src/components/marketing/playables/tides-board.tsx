"use client";

import { DrawingBoard } from "@zoonk/player/drawings/drawing-board";
import { useDeferredValue, useMemo } from "react";
import { getTidesDrawing } from "./tides-drawing";
import { STILL_PLACE, type TidesTry, type TidesWords, UNTRIED } from "./tides-hours";

const PULL_MS = 1400;
/** Whoever asks to see it again missed something, as in the lessons. */
const AGAIN_MS = 2500;
const MOVE_MS = 320;

function getMs({ isAgain, pulls }: { isAgain: boolean; pulls: boolean }): number {
  if (!pulls) {
    return MOVE_MS;
  }

  return isAgain ? AGAIN_MS : PULL_MS;
}

/** The lesson's own drawing, on the player's own board. It loads once the page is scrolled near it. */
export function TidesBoard({
  isAgain,
  isPulling,
  last,
  onMove,
  onSettled,
  words,
}: {
  isAgain: boolean;
  isPulling: boolean;
  last: TidesTry;
  onMove: (place: number) => void;
  onSettled: () => void;
  words: TidesWords;
}) {
  const drawing = useMemo(() => getTidesDrawing(words), [words]);
  // A press made while this was loading still plays: the still water is drawn first, then the press.
  const isDrawn = useDeferredValue(true, false);
  const { place, pulls, run } = isDrawn ? last : UNTRIED;
  const canMove = place !== STILL_PLACE && !isPulling;

  return (
    <DrawingBoard
      drawing={drawing}
      hints={canMove}
      moves={canMove ? drawing.places[place]?.moves : undefined}
      onMove={onMove}
      onSettled={onSettled}
      place={place}
      run={{
        frames: [{ ms: getMs({ isAgain, pulls }), picture: place }],
        from: pulls ? STILL_PLACE : undefined,
        id: String(run),
      }}
      soundsEnabled={false}
    />
  );
}
