import { type Point } from "./image.ts";

const MIN_SIDE = 10;
const MAX_STRETCH = 2.2;

/**
 * Every place in an outline where a square's side could be: a straight piece with a corner at each
 * end. One whole side is enough, so a thumb over the others, or a dark sleeve joined to them, still
 * leaves a guess. Corners go clockwise from the start of the side.
 */
export function guessSquares(outline: Point[]): Point[][] {
  const points = joinStraightPieces(outline);
  const count = points.length;

  if (count < 4) {
    return [];
  }

  if (count === 4) {
    const isSquare = points.every((point, i) =>
      isCorner(points[(i + 3) % 4]!, point, points[(i + 1) % 4]!),
    );

    return isSquare && distance(points[0]!, points[1]!) >= MIN_SIDE ? [points] : [];
  }

  return points.flatMap((_, i) =>
    guessFromSide({
      after: points[(i + 2) % count]!,
      before: points[(i + count - 1) % count]!,
      end: points[(i + 1) % count]!,
      start: points[i]!,
    }),
  );
}

function guessFromSide({
  after,
  before,
  end,
  start,
}: {
  after: Point;
  before: Point;
  end: Point;
  start: Point;
}): Point[][] {
  const side = distance(start, end);

  if (side < MIN_SIDE || !isCorner(before, start, end) || !isCorner(start, end, after)) {
    return [];
  }

  const left = distance(start, before);
  const right = distance(end, after);
  const leftFits = left < side * MAX_STRETCH && left * MAX_STRETCH > side;
  const rightFits = right < side * MAX_STRETCH && right * MAX_STRETCH > side;

  if (leftFits && rightFits && Math.max(left, right) < 1.35 * Math.min(left, right)) {
    return [[start, end, after, before]];
  }

  const depths = [
    ...new Set([
      side,
      leftFits || rightFits ? Math.max(leftFits ? left : 0, rightFits ? right : 0) : side,
    ]),
  ];

  return depths.map((depth) => [
    start,
    end,
    along({ from: end, length: depth, toward: after }),
    along({ from: start, length: depth, toward: before }),
  ]);
}

function along({ from, length, toward }: { from: Point; length: number; toward: Point }): Point {
  const scale = length / distance(from, toward);

  return { x: from.x + (toward.x - from.x) * scale, y: from.y + (toward.y - from.y) * scale };
}

export function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** A clockwise turn between 45 and 135 degrees. */
function isCorner(before: Point, at: Point, after: Point) {
  const { cross, dot } = turn(before, at, after);

  return cross > Math.abs(dot);
}

function turn(before: Point, at: Point, after: Point) {
  const ux = at.x - before.x;
  const uy = at.y - before.y;
  const vx = after.x - at.x;
  const vy = after.y - at.y;

  return { cross: ux * vy - uy * vx, dot: ux * vx + uy * vy };
}

/** Undoes what blur and bent paper do: a corner cut into two small turns, a side with a kink. */
function joinStraightPieces(outline: Point[]): Point[] {
  const sharp = outline.flatMap((point, i) => {
    const count = outline.length;
    const before = outline[(i + count - 1) % count]!;
    const next = outline[(i + 1) % count]!;
    const after = outline[(i + 2) % count]!;

    if (isCutCorner({ after, before, end: next, start: point })) {
      return [crossing({ after, before, end: next, start: point }) ?? point];
    }

    const earlier = outline[(i + count - 2) % count]!;

    return isCutCorner({ after: next, before: earlier, end: point, start: before }) ? [] : [point];
  });

  return sharp.filter((point, i) => {
    const before = sharp[(i + sharp.length - 1) % sharp.length]!;
    const next = sharp[(i + 1) % sharp.length]!;
    const { cross, dot } = turn(before, point, next);
    const length = distance(before, next);

    return !(dot > 0 && Math.abs(cross) < 0.3 * dot && Math.abs(cross) < 0.05 * length * length);
  });
}

type Piece = { after: Point; before: Point; end: Point; start: Point };

function isCutCorner({ after, before, end, start }: Piece) {
  const cut = distance(start, end);

  return cut * 4 < Math.min(distance(before, start), distance(end, after));
}

function crossing({ after, before, end, start }: Piece): Point | null {
  const ux = start.x - before.x;
  const uy = start.y - before.y;
  const vx = after.x - end.x;
  const vy = after.y - end.y;
  const cross = ux * vy - uy * vx;

  if (Math.abs(cross) < 0.3 * Math.hypot(ux, uy) * Math.hypot(vx, vy)) {
    return null;
  }

  const scale = ((end.x - before.x) * vy - (end.y - before.y) * vx) / cross;

  return { x: before.x + ux * scale, y: before.y + uy * scale };
}
