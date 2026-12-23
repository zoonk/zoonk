import { cn } from "@zoonk/ui/lib/utils";
import { DRAWING_WIDTH } from "./drawing-size";

const MARK_RADIUS = 19;
const NUMBER_SIZE = 21;
const HINT_ROOM = 14;

/** On a light surface, in the dark too: a white key, or a place help lights up. */
export const DARK_INK_CLASS =
  "[--background:var(--color-white)] [--foreground:var(--color-neutral-950)]";

/** What help lights up, under the place to play. More contrast outlines it, so the marks on it stay dark on light. */
export const HINT_CLASS =
  "fill-warning contrast-more:fill-amber-300 contrast-more:stroke-amber-800 contrast-more:stroke-3 motion-safe:animate-pulse";

/** As wide as its column, or as tall as the room left in it. */
export function InstrumentDrawing({
  children,
  className,
  height,
  width = DRAWING_WIDTH,
}: {
  children: React.ReactNode;
  className?: string;
  height: number;
  width?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      className={cn("min-h-0 w-full shrink overflow-visible select-none", className)}
      data-slot="instrument-drawing"
      viewBox={`0 0 ${width} ${height}`}
    >
      {children}
    </svg>
  );
}

/** A finger down, with its number. */
export function FingerMark({
  finger,
  radius = MARK_RADIUS,
  x,
  y,
}: {
  finger: number | null;
  radius?: number;
  x: number;
  y: number;
}) {
  return (
    <>
      <circle className="fill-foreground" cx={x} cy={y} r={radius} />
      {finger !== null && (
        <text
          fontSize={NUMBER_SIZE}
          className="fill-background font-semibold"
          dominantBaseline="central"
          textAnchor="middle"
          x={x}
          y={y}
        >
          {finger}
        </text>
      )}
    </>
  );
}

/** Drawn under the mark help points at. */
export function HintGlow({
  radius = MARK_RADIUS,
  room = HINT_ROOM,
  x,
  y,
}: {
  radius?: number;
  room?: number;
  x: number;
  y: number;
}) {
  return <circle className={HINT_CLASS} cx={x} cy={y} r={radius + room} />;
}

/** The same under a bar: a key, a valve, a rung. */
export function HintBar({
  height,
  room = HINT_ROOM,
  width,
  x,
  y,
}: {
  height: number;
  room?: number;
  width: number;
  x: number;
  y: number;
}) {
  return (
    <rect
      className={HINT_CLASS}
      height={height + room * 2}
      rx={room}
      width={width + room * 2}
      x={x - room}
      y={y - room}
    />
  );
}
