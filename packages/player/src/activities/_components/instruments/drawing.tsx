import { cn } from "@zoonk/ui/lib/utils";
import { DRAWING_WIDTH } from "./drawing-size";

const MARK_RADIUS = 19;
const NUMBER_SIZE = 21;
const HINT_GAP = 6;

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
  isHinted = false,
  radius = MARK_RADIUS,
  x,
  y,
}: {
  finger: number | null;
  isHinted?: boolean;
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
      {isHinted && <HintRing radius={radius} x={x} y={y} />}
    </>
  );
}

/** Rings what help points at. */
export function HintRing({ radius, x, y }: { radius: number; x: number; y: number }) {
  return (
    <circle
      className="stroke-warning fill-none"
      cx={x}
      cy={y}
      r={radius + HINT_GAP}
      strokeWidth={5}
    />
  );
}
