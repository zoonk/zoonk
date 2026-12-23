import { type GrayImage } from "../gray-image.ts";
import { distance } from "./guess-squares.ts";
import { type Point, sampleAt } from "./image.ts";
import { INNER_CELLS, MARK_CELLS } from "./mark-shape.ts";

const MAX_SAMPLES = 16;
const MIN_SHARE = 0.3;
/** Of 4, for sides that are straight edges from end to end. */
const MIN_TOTAL_SHARE = 3;
const EDGE_SHARE = 0.4;
const MIN_STEP = 10;

type Line = { share: number; x: number; y: number; dx: number; dy: number };

/**
 * Moves a rough square onto the black frame's outer edge. Each side is the line most of its edge
 * points agree on, so the ones a finger covers don't pull it.
 */
export function fitSquare({
  image,
  square,
}: {
  image: GrayImage;
  square: Point[];
}): Point[] | null {
  const contrast = contrastInside(image, square);

  if (contrast === null) {
    return null;
  }

  const rough = fitOnce({ contrast, image, reach: 0.13, square });

  return rough && fitOnce({ contrast, image, reach: 0.07, square: rough });
}

const OUTSIDE = 0.055;
const INSIDE = 0.083;
const LOOKS_PER_SIDE = 5;
/** Every pattern has 6 to 10 paper cells. A rough square can miss a few. */
const MIN_BRIGHT = 4;
const MAX_BRIGHT = 14;
const MIN_LOOKS = 13;
const MIN_LOOK_STEP = 10;

/**
 * How much brighter paper is than ink here. Null when the square isn't mostly darker just inside its
 * edge than outside, which ends most guesses.
 */
function contrastInside(image: GrayImage, square: Point[]) {
  const [topLeft, topRight, bottomRight, bottomLeft] = square;

  const brightness = (across: number, down: number) => {
    const topX = topLeft!.x + (topRight!.x - topLeft!.x) * across;
    const topY = topLeft!.y + (topRight!.y - topLeft!.y) * across;
    const bottomX = bottomLeft!.x + (bottomRight!.x - bottomLeft!.x) * across;
    const bottomY = bottomLeft!.y + (bottomRight!.y - bottomLeft!.y) * across;

    return sampleAt(image, topX + (bottomX - topX) * down, topY + (bottomY - topY) * down);
  };

  let looks = 0;
  let ink = 0;

  for (let i = 0; i < LOOKS_PER_SIDE; i++) {
    const along = (i + 0.5) / LOOKS_PER_SIDE;

    const top = brightness(along, INSIDE);
    const bottom = brightness(along, 1 - INSIDE);
    const left = brightness(INSIDE, along);
    const right = brightness(1 - INSIDE, along);

    ink += top + bottom + left + right;
    looks += Number(brightness(along, -OUTSIDE) - top >= MIN_LOOK_STEP);
    looks += Number(brightness(along, 1 + OUTSIDE) - bottom >= MIN_LOOK_STEP);
    looks += Number(brightness(-OUTSIDE, along) - left >= MIN_LOOK_STEP);
    looks += Number(brightness(1 + OUTSIDE, along) - right >= MIN_LOOK_STEP);
  }

  if (looks < MIN_LOOKS) {
    return null;
  }

  const usualInk = ink / (4 * LOOKS_PER_SIDE);

  const bright = Array.from({ length: INNER_CELLS * INNER_CELLS }, (_, at) =>
    brightness(
      ((at % INNER_CELLS) + 1.5) / MARK_CELLS,
      (Math.floor(at / INNER_CELLS) + 1.5) / MARK_CELLS,
    ),
  ).filter((value) => value > usualInk + MIN_LOOK_STEP);

  if (bright.length < MIN_BRIGHT || bright.length > MAX_BRIGHT) {
    return null;
  }

  return bright.reduce((sum, value) => sum + value, 0) / bright.length - usualInk;
}

function fitOnce({
  image,
  contrast,
  reach,
  square,
}: {
  image: GrayImage;
  contrast: number;
  reach: number;
  square: Point[];
}): Point[] | null {
  const lines = square.map((corner, i) =>
    fitSide({ contrast, end: square[(i + 1) % 4]!, image, reach, start: corner }),
  );

  if (lines.reduce((sum, line) => sum + line.share, 0) < MIN_TOTAL_SHARE) {
    return null;
  }

  const corners = lines.map((line, i) => meet(lines[(i + 3) % 4]!, line));

  return corners.every((corner) => corner !== null) && isSquarish(corners) ? corners : null;
}

function fitSide({
  end,
  image,
  contrast,
  reach,
  start,
}: {
  end: Point;
  image: GrayImage;
  contrast: number;
  reach: number;
  start: Point;
}): Line {
  const side = distance(start, end);
  const dx = (end.x - start.x) / side;
  const dy = (end.y - start.y) / side;
  const guess = { dx, dy, share: 0, x: start.x, y: start.y };
  const samples = Math.min(Math.max(Math.round(side / 1.5), 8), MAX_SAMPLES);
  const range = Math.max(2, side * reach);
  const alongs: number[] = [];
  const offsets: number[] = [];

  for (let i = 0; i < samples; i++) {
    const along = side * (0.06 + (0.88 * (i + 0.5)) / samples);

    // Clockwise with y down, outside is to the left of the direction of travel.
    const offset = findEdge({
      contrast,
      image,
      nx: dy,
      ny: -dx,
      range,
      x: start.x + dx * along,
      y: start.y + dy * along,
    });

    if (offset !== null) {
      alongs.push(along);
      offsets.push(offset);
    }
  }

  const line = agree({ alongs, offsets, tolerance: Math.max(0.6, side * 0.012) });

  if (!line || line.count < samples * MIN_SHARE) {
    return guess;
  }

  const slope = Math.hypot(1, line.slope);

  return {
    dx: (dx + dy * line.slope) / slope,
    dy: (dy - dx * line.slope) / slope,
    share: line.count / samples,
    x: start.x + dy * line.base,
    y: start.y - dx * line.base,
  };
}

/** How far outward the picture goes from dark to light fastest. */
function findEdge({
  image,
  contrast,
  nx,
  ny,
  range,
  x,
  y,
}: {
  image: GrayImage;
  contrast: number;
  nx: number;
  ny: number;
  range: number;
  x: number;
  y: number;
}) {
  const stride = Math.max(0.5, range / 12);
  const steps = Math.ceil(range / stride);
  const gap = Math.max(1, Math.round(1 / stride));
  const values: number[] = [];

  for (let i = -steps - gap; i <= steps + gap; i++) {
    values.push(sampleAt(image, x + nx * i * stride, y + ny * i * stride));
  }

  const rise = (i: number) => (values[i + 2 * gap] ?? 0) - (values[i] ?? 0);
  const rises = Array.from({ length: 2 * steps + 1 }, (_, i) => rise(i));

  // Past the thin paper edge, a bright window can be a far steeper rise than ink to paper is.
  const steepest = Math.min(Math.max(...rises), contrast);
  const enough = Math.max(steepest * EDGE_SHARE, MIN_STEP);

  const bestAt = rises.findIndex(
    (step, i) => step >= enough && step >= (rises[i - 1] ?? 0) && step >= (rises[i + 1] ?? 0),
  );

  if (bestAt === -1) {
    return null;
  }

  const best = rises[bestAt]!;
  const before = rises[bestAt - 1] ?? best;
  const after = rises[bestAt + 1] ?? best;
  const bend = before - 2 * best + after;
  const shift = bend < 0 ? (0.5 * (before - after)) / bend : 0;

  return (bestAt - steps + shift) * stride;
}

function agree({
  alongs,
  offsets,
  tolerance,
}: {
  alongs: number[];
  offsets: number[];
  tolerance: number;
}) {
  let best = { base: 0, count: 0, slope: 0 };

  for (let i = 0; i < alongs.length; i++) {
    for (let j = i + 2; j < alongs.length; j++) {
      const slope = (offsets[j]! - offsets[i]!) / (alongs[j]! - alongs[i]!);

      if (Math.abs(slope) < 0.35) {
        const base = offsets[i]! - slope * alongs[i]!;
        const count = countNear({ alongs, base, offsets, slope, tolerance });

        if (count > best.count) {
          best = { base, count, slope };
        }
      }
    }
  }

  return best.count < 3 ? null : leastSquares({ alongs, best, offsets, tolerance });
}

function countNear({
  alongs,
  base,
  offsets,
  slope,
  tolerance,
}: {
  alongs: number[];
  base: number;
  offsets: number[];
  slope: number;
  tolerance: number;
}) {
  let count = 0;

  for (let i = 0; i < alongs.length; i++) {
    count += Number(Math.abs(offsets[i]! - base - slope * alongs[i]!) < tolerance);
  }

  return count;
}

function leastSquares({
  alongs,
  best,
  offsets,
  tolerance,
}: {
  alongs: number[];
  best: { base: number; count: number; slope: number };
  offsets: number[];
  tolerance: number;
}) {
  let sumX = 0;
  let sumY = 0;
  let sumXx = 0;
  let sumXy = 0;

  for (const [i, x] of alongs.entries()) {
    const y = offsets[i]!;

    if (Math.abs(y - best.base - best.slope * x) < tolerance) {
      sumX += x;
      sumY += y;
      sumXx += x * x;
      sumXy += x * y;
    }
  }

  const spread = best.count * sumXx - sumX * sumX;

  if (spread < 1e-6) {
    return best;
  }

  const slope = (best.count * sumXy - sumX * sumY) / spread;

  return { base: (sumY - slope * sumX) / best.count, count: best.count, slope };
}

function meet(a: Line, b: Line): Point | null {
  const cross = a.dx * b.dy - a.dy * b.dx;

  if (Math.abs(cross) < 0.4) {
    return null;
  }

  const along = ((b.x - a.x) * b.dy - (b.y - a.y) * b.dx) / cross;

  return { x: a.x + a.dx * along, y: a.y + a.dy * along };
}

function isSquarish(corners: Point[]) {
  const sides = corners.map((corner, i) => distance(corner, corners[(i + 1) % 4]!));

  return Math.min(...sides) > 8 && Math.max(...sides) < 3 * Math.min(...sides);
}
