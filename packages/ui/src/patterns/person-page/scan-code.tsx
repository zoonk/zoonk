import { cn } from "@zoonk/ui/lib/utils";

const FINDER = 7;

/** How much of the code's side the empty middle takes, for whose page it is. The code's correction makes up for it. */
const MIDDLE_SHARE = 0.2;

/** The quiet zone a phone's camera needs. */
const BORDER = 2;

/** Each square is a little smaller than its place, so they stand apart. */
const SQUARE = { corner: 0.3, inset: 0.05, width: 0.9 };

/** A finder is a ring one square thick around a filled middle. */
const RING = { corner: 1.7, inset: 0.5, width: FINDER - 1 };
const EYE = { corner: 0.9, inset: 2, width: 3 };

type Place = { x: number; y: number };

function getCorners(size: number): Place[] {
  return [
    { x: 0, y: 0 },
    { x: size - FINDER, y: 0 },
    { x: 0, y: size - FINDER },
  ];
}

function isInside({ from, place, width }: { from: Place; place: Place; width: number }): boolean {
  return (
    place.x >= from.x && place.x < from.x + width && place.y >= from.y && place.y < from.y + width
  );
}

/** In whole squares, an odd number of them as every code's side is. */
function getMiddle(size: number): number {
  const width = Math.ceil(size * MIDDLE_SHARE);
  return width % 2 === 0 ? width + 1 : width;
}

function listSquares(rows: readonly string[]): Place[] {
  const size = rows.length;
  const width = getMiddle(size);
  const middle = (size - width) / 2;

  const kept = [
    ...getCorners(size).map((from) => ({ from, width: FINDER })),
    { from: { x: middle, y: middle }, width },
  ];

  return rows
    .flatMap((row, y) =>
      Array.from(row, String).flatMap((square, x) => (square === "1" ? [{ x, y }] : [])),
    )
    .filter((place) => !kept.some((area) => isInside({ ...area, place })));
}

function Square({
  isRing = false,
  place,
  shape,
}: {
  isRing?: boolean;
  place: Place;
  shape: typeof SQUARE;
}) {
  return (
    <rect
      fill={isRing ? "none" : "currentColor"}
      height={shape.width}
      rx={shape.corner}
      stroke={isRing ? "currentColor" : undefined}
      width={shape.width}
      x={place.x + shape.inset}
      y={place.y + shape.inset}
    />
  );
}

/**
 * An address to scan, in rounded squares with room in the middle for a face. Ink on white in dark
 * mode too, or a camera doesn't read it. `rows` is a `1` for each dark square and a `0` for a light one.
 */
export function ScanCode({
  children,
  className,
  label,
  rows,
}: {
  children: React.ReactNode;
  className?: string;
  label: string;
  rows: readonly string[];
}) {
  const size = rows.length;
  const box = size + BORDER * 2;

  return (
    <div className={cn("relative bg-white text-black", className)}>
      <svg
        aria-label={label}
        className="block size-full"
        role="img"
        viewBox={`${-BORDER} ${-BORDER} ${box} ${box}`}
      >
        {listSquares(rows).map((place) => (
          <Square key={`${place.x}-${place.y}`} place={place} shape={SQUARE} />
        ))}
        {getCorners(size).map((place) => (
          <g key={`${place.x}-${place.y}`}>
            <Square isRing place={place} shape={RING} />
            <Square place={place} shape={EYE} />
          </g>
        ))}
      </svg>
      <span className="absolute inset-0 flex items-center justify-center">{children}</span>
    </div>
  );
}
