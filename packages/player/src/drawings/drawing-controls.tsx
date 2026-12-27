"use client";

import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import { type DragMove, type Spot, type TapMove } from "./_utils/drawing-moves";
import { getCenter } from "./_utils/painted-shapes";
import { type useHeldMove } from "./use-held-move";

function percent(part: number, whole: number): string {
  return `${((part / whole) * 100).toFixed(2)}%`;
}

const LEAST_TOUCH = "48px";

/** Over the thing on the drawing, never smaller than a finger however small the phone. */
function touchStyle(drawing: LessonDrawing, spot: Spot, room = 0): React.CSSProperties {
  const { x, y } = getCenter(spot);

  return {
    height: `max(${LEAST_TOUCH}, ${percent(spot.height + room, drawing.height)})`,
    left: percent(x, drawing.width),
    top: percent(y, drawing.height),
    width: `max(${LEAST_TOUCH}, ${percent(spot.width + room, drawing.width)})`,
  };
}

export function TapControl({
  drawing,
  move,
  onTap,
  spot,
}: {
  drawing: LessonDrawing;
  move: TapMove;
  onTap: () => void;
  spot: Spot;
}) {
  return (
    <button
      aria-label={move.label}
      className="focus-visible:ring-ring/50 absolute -translate-1/2 rounded-xl outline-none focus-visible:ring-3"
      onClick={onTap}
      style={touchStyle(drawing, spot)}
      type="button"
    />
  );
}

const DRAG_ROOM = 16;

const KEY_STEPS: Readonly<Record<string, number>> = {
  ArrowDown: -1,
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: 1,
};

export function DragControl({
  at,
  drawing,
  move,
  onStep,
  pointer,
  spot,
}: {
  at: number;
  drawing: LessonDrawing;
  move: DragMove;
  onStep: (place: number | undefined) => void;
  pointer: ReturnType<ReturnType<typeof useHeldMove>["pointerFor"]>;
  spot: Spot;
}) {
  const last = move.stops.length - 1;
  const stop = Math.round(at);

  return (
    <div
      aria-label={move.label}
      aria-valuemax={last}
      aria-valuemin={0}
      aria-valuenow={stop}
      aria-valuetext={move.stops[stop]?.label}
      className="focus-visible:ring-ring/50 absolute -translate-1/2 cursor-grab touch-none rounded-full outline-none focus-visible:ring-3 active:cursor-grabbing"
      onKeyDown={(event) => {
        const by = KEY_STEPS[event.key];

        if (by) {
          event.preventDefault();
          event.stopPropagation();
          onStep(move.stops[Math.min(last, Math.max(0, stop + by))]?.to);
        }
      }}
      role="slider"
      style={touchStyle(drawing, spot, DRAG_ROOM)}
      tabIndex={0}
      {...pointer}
    />
  );
}
