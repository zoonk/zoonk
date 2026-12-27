"use client";

import { DrawingBoard } from "@zoonk/player/drawings/drawing-board";
import { useDeferredValue, useMemo } from "react";
import { getTidesDrawing } from "./tides-drawing";
import { STILL_PLACE, type TidesTry, type TidesWords, UNTRIED } from "./tides-hours";

const PULL_MS = 1400;
const MOVE_MS = 320;

/** The lesson's own drawing, on the player's own board. It loads once the page is scrolled near it. */
export function TidesBoard({
  isPulling,
  last,
  onMove,
  onSettled,
  words,
}: {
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
        frames: [{ ms: pulls ? PULL_MS : MOVE_MS, picture: place }],
        from: pulls ? STILL_PLACE : undefined,
        id: String(run),
      }}
      soundsEnabled={false}
    />
  );
}
