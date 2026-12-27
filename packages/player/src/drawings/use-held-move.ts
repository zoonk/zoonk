"use client";

import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import { type PointerEvent, useState } from "react";
import { blendShapes } from "./_utils/blend-shapes";
import { type Point, dragAlong } from "./_utils/drag-way";
import { type DragMove, getDragWay } from "./_utils/drawing-moves";
import { type PaintedShape, getPictureShapes } from "./_utils/painted-shapes";

type Held = { at: number; from: { at: number } & Point; move: DragMove };

function getHeldShapes(drawing: LessonDrawing, { at, move }: Held): readonly PaintedShape[] {
  const shapesAt = (stop: number) => {
    const to = move.stops[Math.min(stop, move.stops.length - 1)]?.to ?? 0;
    return getPictureShapes(drawing, drawing.places[to]?.picture ?? 0);
  };

  const stop = Math.floor(at);
  return blendShapes(shapesAt(stop), shapesAt(stop + 1), at - stop);
}

/**
 * The thing under a finger, which follows it along its stops. Letting go leaves it at the nearest
 * one, and a gesture or a call that takes the finger away leaves it where it was.
 */
export function useHeldMove({
  drawing,
  onDrop,
  pointOf,
}: {
  drawing: LessonDrawing;
  onDrop: (shapes: readonly PaintedShape[], place?: number) => void;
  pointOf: (event: PointerEvent) => Point;
}) {
  const [held, setHeld] = useState<Held | null>(null);
  const shapes = held && getHeldShapes(drawing, held);

  const drop = (place?: number) => {
    if (shapes) {
      setHeld(null);
      onDrop(shapes, place);
    }
  };

  return {
    held,
    pointerFor: (move: DragMove, at: number) => ({
      onPointerCancel: () => drop(),
      onPointerDown: (event: PointerEvent) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        setHeld({ at, from: { at, ...pointOf(event) }, move });
      },
      onPointerMove: (event: PointerEvent) => {
        if (held?.move.id === move.id) {
          const { from } = held;
          const point = pointOf(event);
          const by = { x: point.x - from.x, y: point.y - from.y };
          const stops = getDragWay(drawing, move);
          setHeld({ ...held, at: dragAlong({ at: from.at, by, stops }) });
        }
      },
      onPointerUp: () => drop(held?.move.stops[Math.round(held.at)]?.to),
    }),
    shapes,
  };
}
