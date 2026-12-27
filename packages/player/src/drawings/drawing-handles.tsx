import { cn } from "@zoonk/ui/lib/utils";
import { type Point, pointAlong } from "./_utils/drag-way";
import { inkCss } from "./_utils/drawing-ink";
import { type Spot, findKnob } from "./_utils/drawing-moves";
import { type PaintedShape, getCenter } from "./_utils/painted-shapes";

const RING_GAP = 5;
const DEFAULT_ROUND = 8;
const MOST_ROUND_WIDTH = 64;
const NEARLY_SQUARE = 8;

function isRoundThing({ height, round, width }: Spot): boolean {
  return (
    Math.abs(width - height) < NEARLY_SQUARE &&
    width < MOST_ROUND_WIDTH &&
    (round === 0 || round >= width / 2 - 1)
  );
}

const RING_LINES = [
  { className: "stroke-(--drawing-panel)", width: 7 },
  { className: "stroke-viz-accent", width: 3 },
];

/** Around something to tap, in its own shape. */
export function DrawingRing({ spot }: { spot: Spot }) {
  const { x, y } = getCenter(spot);

  return (
    <g className="drawing-ring fill-none">
      {RING_LINES.map(({ className, width }) =>
        isRoundThing(spot) ? (
          <circle
            className={className}
            cx={x}
            cy={y}
            key={width}
            r={Math.max(spot.width, spot.height) / 2 + RING_GAP}
            strokeWidth={width}
          />
        ) : (
          <rect
            className={className}
            height={spot.height + RING_GAP * 2}
            key={width}
            rx={(spot.round || DEFAULT_ROUND) + RING_GAP}
            strokeWidth={width}
            width={spot.width + RING_GAP * 2}
            x={spot.x - RING_GAP}
            y={spot.y - RING_GAP}
          />
        ),
      )}
    </g>
  );
}

const AT_STOP = 0.05;

/** The next stops from here, one each way, so on a curve the arrows follow it. */
function getWays(stops: readonly Point[], at: number, here: Point) {
  const next = stops[Math.floor(at + AT_STOP) + 1];
  const last = stops[Math.ceil(at - AT_STOP) - 1];

  return [last, next].flatMap((to) =>
    to ? [{ angle: Math.atan2(to.y - here.y, to.x - here.x), isNext: to === next }] : [],
  );
}

function reachOf({ height, width }: Spot, angle: number): number {
  return (Math.abs(Math.cos(angle)) * width + Math.abs(Math.sin(angle)) * height) / 2;
}

const HALF_TURN = 180;

function toDegrees(angle: number): string {
  return ((angle * HALF_TURN) / Math.PI).toFixed(2);
}

const THIN_REACH = 10;
const HANDLE_RADIUS = 14;
const HELD_RADIUS = 16;
const ARROW = { from: 4, to: 15 };

/** Something to drag: a knob, or a thin thing, is held by its handle. Anything else has arrows at its sides. */
export function DrawingDragHandle({
  at,
  isHeld,
  shapes,
  spot,
  stops,
}: {
  at: number;
  isHeld: boolean;
  shapes: readonly PaintedShape[];
  spot: Spot;
  stops: readonly Point[];
}) {
  const here = pointAlong(stops, at);
  const ways = getWays(stops, at, here);
  const knob = findKnob(spot, shapes);
  const isThin = ways[0] !== undefined && reachOf(spot, ways[0].angle) < THIN_REACH;
  const middle = `translate(${here.x + (knob?.x ?? 0)} ${here.y + (knob?.y ?? 0)})`;

  if (knob || isThin) {
    return (
      <g transform={middle}>
        <circle
          className="fill-viz-accent stroke-(--drawing-panel)"
          r={isHeld ? HELD_RADIUS : HANDLE_RADIUS}
          strokeWidth={3}
          style={knob?.ink && { fill: inkCss(knob.ink) }}
        />
        {ways.map(({ angle, isNext }) => (
          <g key={String(isNext)} transform={`rotate(${toDegrees(angle)})`}>
            <path
              className={cn("fill-background", isNext && "drawing-arrow")}
              d="M3.5 -5.5L10.5 0L3.5 5.5Z"
            />
          </g>
        ))}
      </g>
    );
  }

  return (
    <g className={cn(isHeld && "opacity-60")} transform={middle}>
      {ways.map(({ angle, isNext }) => {
        const reach = reachOf(spot, angle);

        return (
          <g key={String(isNext)} transform={`rotate(${toDegrees(angle)})`}>
            <path
              className={cn(
                "fill-viz-accent stroke-(--drawing-panel) [paint-order:stroke]",
                isNext && "drawing-arrow",
              )}
              d={`M${reach + ARROW.from} -9L${reach + ARROW.to} 0L${reach + ARROW.from} 9Z`}
              strokeLinejoin="round"
              strokeWidth={3}
            />
          </g>
        );
      })}
    </g>
  );
}
