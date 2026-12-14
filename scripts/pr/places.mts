import { type Box, type Pixels, offsetOf } from "./pixels.mts";
import { MARGIN, differsBy, growToBlank } from "./place-edges.mts";

export { type Box } from "./pixels.mts";

/** In CSS pixels: changes closer than this read as one thing, such as a card's title and its line below. */
const MERGE_GAP = 24;

/** In CSS pixels: a screen this narrow is a phone's, where a crop takes the full width so a row keeps its label. */
const NARROW = 600;

/** In CSS pixels: the least height a crop starts from, so a line that moved a little still shows what it is. */
const LEAST_HEIGHT = 40;

/** In CSS pixels: the farthest a place may have moved up or down and still count as moved. */
const MOST_MOVED = 32;

const MAX_PLACES = 4;

/** Past this share of the shot, the change is the whole screen and the whole shots show it best. */
const WHOLE_SCREEN = 0.75;

/**
 * Browsers and simulators draw a moved element on whole device pixels, so shifted back it matches
 * to within this much; a recolor or a new word differs by more.
 */
const MOVE_LEVELS = 16;

/** What may still differ once a moved place is shifted back, of what differs in place, such as a cursor. */
const MOVED_SHARE = 0.05;

/** A crop's sides stay in the same column when they share more than this part of the narrower one's width. */
const SAME_COLUMN = 0.25;

/** Device pixels a grid cell covers on each side; a changed pixel marks its whole cell. */
export const CELL = 8;

/** For a shot from elsewhere, such as a simulator: phones shoot at 3×, other screens mostly at 2×. */
export function guessScale({ height, width }: { height: number; width: number }): number {
  return height > width ? 3 : 2;
}

function union(first: Box, second: Box): Box {
  const x = Math.min(first.x, second.x);
  const y = Math.min(first.y, second.y);
  const right = Math.max(first.x + first.width, second.x + second.width);
  const bottom = Math.max(first.y + first.height, second.y + second.height);
  return { height: bottom - y, width: right - x, x, y };
}

function gapDown(first: Box, second: Box): number {
  return Math.max(first.y - (second.y + second.height), second.y - (first.y + first.height));
}

/** The gap between two boxes; negative when they overlap. */
function distance(first: Box, second: Box): number {
  const across = Math.max(first.x - (second.x + second.width), second.x - (first.x + first.width));
  return Math.max(across, gapDown(first, second));
}

function joinPair(boxes: Box[], [one, other]: [Box, Box]): Box[] {
  return [...boxes.filter((box) => box !== one && box !== other), union(one, other)];
}

function closestPair(boxes: Box[]): { apart: number; pair: [Box, Box] } | undefined {
  let closest: { apart: number; pair: [Box, Box] } | undefined;

  for (const [index, one] of boxes.entries()) {
    for (const other of boxes.slice(index + 1)) {
      const apart = distance(one, other);

      if (!closest || apart < closest.apart) {
        closest = { apart, pair: [one, other] };
      }
    }
  }

  return closest;
}

/** Joins the closest two until every two are at least `gap` apart and there are at most `most`. */
function mergeClose(boxes: Box[], gap: number, most: number): Box[] {
  let merged = boxes;

  for (let closest = closestPair(merged); closest; closest = closestPair(merged)) {
    if (closest.apart >= gap && merged.length <= most) {
      return merged;
    }

    merged = joinPair(merged, closest.pair);
  }

  return merged;
}

function stackedPair(boxes: Box[], gap: number): [Box, Box] | undefined {
  for (const [index, one] of boxes.entries()) {
    for (const other of boxes.slice(index + 1)) {
      const shared = Math.min(one.x + one.width, other.x + other.width) - Math.max(one.x, other.x);

      if (shared > Math.min(one.width, other.width) * SAME_COLUMN && gapDown(one, other) <= gap) {
        return [one, other];
      }
    }
  }

  return undefined;
}

/** Boxes that overlap, or sit within `gap` of each other in the same column, become one. */
function joinStacked(boxes: Box[], gap: number): Box[] {
  let joined = boxes;

  for (let pair = stackedPair(joined, gap); pair; pair = stackedPair(joined, gap)) {
    joined = joinPair(joined, pair);
  }

  return joined;
}

function neighbors({ columns, index, rows }: { columns: number; index: number; rows: number }) {
  const column = index % columns;
  const row = Math.floor(index / columns);

  return [-1, 0, 1].flatMap((down) =>
    [-1, 0, 1].flatMap((across) => {
      const nextRow = row + down;
      const nextColumn = column + across;
      const inside = nextRow >= 0 && nextRow < rows && nextColumn >= 0 && nextColumn < columns;
      return inside ? [nextRow * columns + nextColumn] : [];
    }),
  );
}

/** The changed cells' boxes, one per run of cells that touch. */
function cellBoxes({ cells, columns, rows }: { cells: Uint8Array; columns: number; rows: number }) {
  const seen = new Uint8Array(cells.length);
  const boxes: Box[] = [];

  for (let start = 0; start < cells.length; start += 1) {
    if (cells[start] && !seen[start]) {
      seen[start] = 1;
      const queue = [start];
      const found = { bottom: -1, left: columns, right: -1, top: rows };

      for (let index = queue.pop(); index !== undefined; index = queue.pop()) {
        const column = index % columns;
        const row = Math.floor(index / columns);
        found.left = Math.min(found.left, column);
        found.right = Math.max(found.right, column);
        found.top = Math.min(found.top, row);
        found.bottom = Math.max(found.bottom, row);

        const unseen = neighbors({ columns, index, rows }).filter(
          (next) => cells[next] && !seen[next],
        );

        for (const next of unseen) {
          seen[next] = 1;
          queue.push(next);
        }
      }

      boxes.push({
        height: (found.bottom - found.top + 1) * CELL,
        width: (found.right - found.left + 1) * CELL,
        x: found.left * CELL,
        y: found.top * CELL,
      });
    }
  }

  return boxes;
}

/** How many of the box's pixels clearly differ from the after's `shift` pixels lower, counting up to `most`. */
function mismatches({
  after,
  before,
  box,
  most,
  shift,
}: {
  after: Pixels;
  before: Pixels;
  box: Box;
  most: number;
  shift: number;
}): number {
  let different = 0;

  for (let y = box.y; y < box.y + box.height && different <= most; y += 1) {
    for (let x = box.x; x < box.x + box.width; x += 1) {
      const left = offsetOf(before, x, y);
      const right = offsetOf(after, x, y + shift);

      if (
        left === undefined ||
        right === undefined ||
        differsBy({ first: before, left, levels: MOVE_LEVELS, right, second: after })
      ) {
        different += 1;
      }
    }
  }

  return different;
}

/**
 * Whether the box's before shows the same as the after, only higher or lower, as what sits below
 * a line that grew does.
 */
function onlyMoved({
  box,
  images: [before, after],
  scale,
}: {
  box: Box;
  images: Pixels[];
  scale: number;
}): boolean {
  if (!before || !after) {
    return false;
  }

  const inPlace = mismatches({ after, before, box, most: Infinity, shift: 0 });
  const allowed = inPlace * MOVED_SHARE;
  const farthest = MOST_MOVED * scale;

  for (let shift = -farthest; shift <= farthest; shift += 1) {
    if (shift !== 0 && mismatches({ after, before, box, most: allowed, shift }) <= allowed) {
      return inPlace > 0;
    }
  }

  return false;
}

/**
 * The separate places that changed, each grown to the blank space around it, top to bottom. Places
 * that only moved are left out when others changed; none when the change covers the screen.
 */
export function placesOf({
  cells,
  columns,
  images,
  rows,
  scale,
}: {
  cells: Uint8Array;
  columns: number;
  images: Pixels[];
  rows: number;
  scale: number;
}): Box[] {
  const width = Math.max(...images.map((image) => image.width));
  const height = Math.max(...images.map((image) => image.height));
  const limit = { height, width };
  const narrow = width / scale <= NARROW;
  const least = LEAST_HEIGHT * scale;
  const close = mergeClose(cellBoxes({ cells, columns, rows }), MERGE_GAP * scale, Infinity);

  const grown = close.map((box) => {
    const tall = Math.max(box.height, least);
    const top = Math.max(0, Math.min(height - tall, box.y - Math.floor((tall - box.height) / 2)));

    const start = narrow
      ? { height: tall, width, x: 0, y: top }
      : { height: tall, width: Math.min(width - box.x, box.width), x: box.x, y: top };

    return growToBlank({ box: start, images, limit, scale });
  });

  const merged = mergeClose(joinStacked(grown, MARGIN * scale), -Infinity, MAX_PLACES);
  const changed = merged.filter((box) => !onlyMoved({ box, images, scale }));

  const places = (changed.length > 0 ? changed : merged).toSorted(
    (first, second) => first.y - second.y || first.x - second.x,
  );

  const covered = places.reduce((sum, box) => sum + box.width * box.height, 0);
  return covered > width * height * WHOLE_SCREEN ? [] : places;
}
