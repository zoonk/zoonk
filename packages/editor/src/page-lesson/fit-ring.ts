import { type PictureArea } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { type Point } from "./areas";

/** A picture's colors, four numbers a pixel, small enough to read at once. */
export type Pixels = { data: ArrayLike<number>; height: number; width: number };

type Box = { bottom: number; left: number; right: number; top: number };
type Color = readonly [number, number, number];

/** In pixels of a picture whose short side is `SHORT_SIDE`, about as wide as a phone. */
export const SHORT_SIDE = 360;
/** Wide enough for an icon beside its word, too narrow for the next button. */
const GAP = { x: 14, y: 5 };
const AROUND = { x: 24, y: 12 };
const PADDING = 8;
const LEAST = 32;
/** Thinner is a line between two things, not one of them. */
const LINE = 5;

/** Text's soft edges and a photo's grain stay under it, and a pale border doesn't. */
const DIFFERENCE = 10;
const COLOR_STEP = 8;
const PARTS = 4;
/** What rounded corners leave of a straight edge. */
const EDGE_SHARE = 0.8;
/** The press itself, then a fingertip around it. */
const NEAR = 10;
const FAR = 20;
const BESIDE = [0, -NEAR, NEAR, -FAR, FAR];

const MOST = { height: 0.3, width: 0.97 };

function readColor({ data, width }: Pixels, x: number, y: number): Color {
  const at = (y * width + x) * PARTS;
  return [data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0];
}

/** The color most of the picture has right around a point: what its words stand on. */
function findGround(pixels: Pixels, { x, y }: Point): Color {
  const seen = new Map<string, { color: Color; count: number }>();

  for (let row = Math.max(0, y - AROUND.y); row < Math.min(pixels.height, y + AROUND.y); row += 1) {
    for (let at = Math.max(0, x - AROUND.x); at < Math.min(pixels.width, x + AROUND.x); at += 1) {
      const color = readColor(pixels, at, row);
      const key = color.map((part) => Math.round(part / COLOR_STEP)).join(",");
      const found = seen.get(key) ?? { color, count: 0 };
      found.count += 1;
      seen.set(key, found);
    }
  }

  const [most] = [...seen.values()].toSorted((one, other) => other.count - one.count);
  return most?.color ?? readColor(pixels, x, y);
}

/** What stands together around a point, such as an icon and its words. */
function growAround({ hasInk, point, size }: Search): Box {
  const box = { bottom: point.y + 1, left: point.x, right: point.x + 1, top: point.y };

  for (let isGrowing = true; isGrowing;) {
    const sides = {
      bottom: { ...box, bottom: Math.min(size.height, box.bottom + GAP.y), top: box.bottom },
      left: { ...box, left: Math.max(0, box.left - GAP.x), right: box.left },
      right: { ...box, left: box.right, right: Math.min(size.width, box.right + GAP.x) },
      top: { ...box, bottom: box.top, top: Math.max(0, box.top - GAP.y) },
    };

    const inked = (["bottom", "left", "right", "top"] as const).filter((side) =>
      hasInk(sides[side]),
    );

    for (const side of inked) {
      box[side] += side === "bottom" || side === "right" ? 1 : -1;
    }

    isGrowing = inked.length > 0;
  }

  // The press itself can be beside it all.
  while (box.top < box.bottom && !hasInk({ ...box, bottom: box.top + 1 })) {
    box.top += 1;
  }

  while (box.bottom > box.top && !hasInk({ ...box, top: box.bottom - 1 })) {
    box.bottom -= 1;
  }

  while (box.left < box.right && !hasInk({ ...box, right: box.left + 1 })) {
    box.left += 1;
  }

  while (box.right > box.left && !hasInk({ ...box, left: box.right - 1 })) {
    box.right -= 1;
  }

  return box;
}

type Search = {
  hasInk: (box: Box) => boolean;
  point: Point;
  size: { height: number; width: number };
};

/** All of the ground joined to a point, whatever stands on it. */
function spread({ from, isInk, size }: Omit<Search, "hasInk" | "point"> & Ground): Box {
  const box = { bottom: from.y + 1, left: from.x, right: from.x + 1, top: from.y };
  const seen = new Uint8Array(size.width * size.height);
  const waiting = [from.y * size.width + from.x];
  seen[waiting[0] ?? 0] = 1;

  while (waiting.length > 0) {
    const at = waiting.pop() ?? 0;
    const [x, y] = [at % size.width, Math.floor(at / size.width)];
    box.left = Math.min(box.left, x);
    box.right = Math.max(box.right, x + 1);
    box.top = Math.min(box.top, y);
    box.bottom = Math.max(box.bottom, y + 1);

    const beside = [
      x > 0 && at - 1,
      x < size.width - 1 && at + 1,
      y > 0 && at - size.width,
      y < size.height - 1 && at + size.width,
    ];

    for (const next of beside) {
      if (
        next !== false &&
        !seen[next] &&
        !isInk(next % size.width, Math.floor(next / size.width))
      ) {
        seen[next] = 1;
        waiting.push(next);
      }
    }
  }

  return box;
}

type Ground = { from: Point; isInk: (x: number, y: number) => boolean };

/** The button the ground is, when an edge goes all around it. */
function findButton({
  inkShare,
  size,
  ...ground
}: Ground & { inkShare: (box: Box) => number; size: Search["size"] }): Box | null {
  const box = spread({ ...ground, size });

  const isInside =
    box.left > 0 && box.top > 0 && box.right < size.width && box.bottom < size.height;

  const edges = [
    { ...box, bottom: box.top, top: box.top - 1 },
    { ...box, bottom: box.bottom + 1, top: box.bottom },
    { ...box, left: box.left - 1, right: box.left },
    { ...box, left: box.right, right: box.right + 1 },
  ];

  const isSmall = box.bottom - box.top <= size.height * MOST.height;

  return isInside && isSmall && edges.every((edge) => inkShare(edge) >= EDGE_SHARE) ? box : null;
}

function fitAt(pixels: Pixels, at: Point): PictureArea | null {
  const { height, width } = pixels;
  const ground = findGround(pixels, at);

  const isInk = (x: number, y: number) =>
    readColor(pixels, x, y).some(
      (part, index) => Math.abs(part - (ground[index] ?? 0)) > DIFFERENCE,
    );

  function countInk({ bottom, left, right, top }: Box): number {
    let count = 0;

    for (let y = top; y < bottom; y += 1) {
      for (let x = left; x < right; x += 1) {
        count += Number(isInk(x, y));
      }
    }

    return count;
  }

  const inkShare = (box: Box) =>
    countInk(box) / Math.max(1, (box.right - box.left) * (box.bottom - box.top));

  const words = growAround({ hasInk: (box) => countInk(box) > 0, point: at, size: pixels });

  // What was found is ink, and the ground starts right beside it.
  const from = isInk(at.x, at.y)
    ? { x: Math.max(0, words.left - 1), y: Math.floor((words.top + words.bottom) / 2) }
    : at;

  const found = findButton({ from, inkShare, isInk, size: pixels }) ?? words;
  const size = { height: found.bottom - found.top, width: found.right - found.left };

  if (
    (countInk(words) === 0 && found === words) ||
    Math.min(size.height, size.width) < LINE ||
    size.height > height * MOST.height ||
    size.width > width * MOST.width
  ) {
    return null;
  }

  const extra = {
    x: Math.max(PADDING, (LEAST - size.width) / 2),
    y: Math.max(PADDING, (LEAST - size.height) / 2),
  };

  const [left, top] = [Math.max(0, found.left - extra.x), Math.max(0, found.top - extra.y)];

  return {
    height: (Math.min(height, found.bottom + extra.y) - top) / height,
    width: (Math.min(width, found.right + extra.x) - left) / width,
    x: left / width,
    y: top / height,
  };
}

/**
 * The control under a press on a screenshot, so one press rings a whole button and not a part of it.
 * A finger often lands just over or under it, so it's looked for there too. Null where nothing
 * stands out, such as on a photo.
 */
export function fitRing({ pixels, point }: { pixels: Pixels; point: Point }): PictureArea | null {
  const { height, width } = pixels;

  for (const y of BESIDE) {
    const ring = fitAt(pixels, {
      x: Math.min(width - 1, Math.max(0, Math.floor(point.x * width))),
      y: Math.min(height - 1, Math.max(0, Math.floor(point.y * height) + y)),
    });

    if (ring) {
      return ring;
    }
  }

  return null;
}
