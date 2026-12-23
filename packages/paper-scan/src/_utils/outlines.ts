import { type Point } from "./image.ts";

const DARK = 1;
const SEEN = 2;
const MIN_STEPS = 24;

/**
 * Walks every border between dark and light once, keeping dark on the right, and calls `onOutline`
 * with its corner points as x, y pairs. The array is reused between calls.
 */
export function walkOutlines({
  dark,
  height,
  onOutline,
  width,
}: {
  dark: Uint8Array;
  height: number;
  onOutline: (points: Int16Array, count: number) => void;
  width: number;
}) {
  const points = { list: new Int16Array(1 << 16) };

  for (let y = 1; y < height - 1; y++) {
    const line = y * width;

    for (let x = 1; x < width; x++) {
      if (dark[line + x] === DARK && (dark[line + x - 1]! & DARK) === 0) {
        const count = walkOne({ dark, points, startX: x, startY: y, width });

        if (count >= MIN_STEPS) {
          onOutline(points.list, count);
        }
      }
    }
  }
}

function walkOne({
  dark,
  points,
  startX,
  startY,
  width,
}: {
  dark: Uint8Array;
  points: { list: Int16Array };
  startX: number;
  startY: number;
  width: number;
}) {
  let { list } = points;
  let count = 0;
  let x = startX;
  let y = startY + 1;
  let dx = 0;
  let dy = -1;

  do {
    if (2 * count + 2 > list.length) {
      const longer = new Int16Array(list.length * 2);
      longer.set(list);
      list = longer;
      points.list = longer;
    }

    list[2 * count] = x;
    list[2 * count + 1] = y;
    count++;

    if (dy === -1) {
      dark[(y - 1) * width + x]! |= SEEN;
    }

    x += dx;
    y += dy;

    // The two pixels ahead: `right` touches the dark side, `left` the light side.
    const right = (y + ((dy + dx - 1) >> 1)) * width + x + ((dx - dy - 1) >> 1);
    const left = (y + ((dy - dx - 1) >> 1)) * width + x + ((dx + dy - 1) >> 1);

    if ((dark[right]! & DARK) === 0) {
      const turned = dx;
      dx = -dy;
      dy = turned;
    } else if ((dark[left]! & DARK) !== 0) {
      const turned = dx;
      dx = dy;
      dy = -turned;
    }
  } while (x !== startX || y !== startY + 1 || dy !== -1 || dx !== 0);

  return count;
}

const TOLERANCE = 1.6;

/** The outline's corners, without the small steps pixels leave on a straight line. */
export function simplifyOutline(points: Int16Array, count: number): Point[] {
  const first = farthestFrom({ count, from: 0, points });
  const second = farthestFrom({ count, from: first, points });
  const start = Math.min(first, second);
  const end = Math.max(first, second);
  const kept: number[] = [start];

  splitBetween({ count, end, kept, points, start });
  kept.push(end);
  splitBetween({ count, end: start + count, kept, points, start: end });

  return kept.map((index) => pointAt(points, index % count));
}

function pointAt(points: Int16Array, index: number): Point {
  return { x: points[2 * index]! - 0.5, y: points[2 * index + 1]! - 0.5 };
}

function farthestFrom({
  count,
  from,
  points,
}: {
  count: number;
  from: number;
  points: Int16Array;
}) {
  const x = points[2 * from]!;
  const y = points[2 * from + 1]!;
  let best = from;
  let bestDistance = -1;

  for (let i = 0; i < count; i++) {
    const distance = (points[2 * i]! - x) ** 2 + (points[2 * i + 1]! - y) ** 2;

    if (distance > bestDistance) {
      bestDistance = distance;
      best = i;
    }
  }

  return best;
}

function splitBetween({
  count,
  end,
  kept,
  points,
  start,
}: {
  count: number;
  end: number;
  kept: number[];
  points: Int16Array;
  start: number;
}) {
  if (end - start < 2) {
    return;
  }

  const ax = points[2 * (start % count)]!;
  const ay = points[2 * (start % count) + 1]!;
  const dx = points[2 * (end % count)]! - ax;
  const dy = points[2 * (end % count) + 1]! - ay;
  const length = Math.hypot(dx, dy);
  let farthest = -1;
  let distance = TOLERANCE * (length || 1);

  for (let i = start + 1; i < end; i++) {
    const at = i >= count ? i - count : i;
    const px = points[2 * at]! - ax;
    const py = points[2 * at + 1]! - ay;
    const away = length === 0 ? Math.hypot(px, py) : Math.abs(px * dy - py * dx);

    if (away > distance) {
      distance = away;
      farthest = i;
    }
  }

  if (farthest !== -1) {
    splitBetween({ count, end: farthest, kept, points, start });
    kept.push(farthest);
    splitBetween({ count, end, kept, points, start: farthest });
  }
}
