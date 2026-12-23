import { type Box } from "../layout-sheet.ts";
import { type Homography, fitHomography, mapPoint } from "./homography.ts";
import { type Point } from "./image.ts";

/** From millimeters on the page to pixels in the picture. */
export type PageMap = (x: number, y: number) => Point;

export type FoundCorner = { corners: Point[]; index: number };

/** How far the page is from flat at one corner mark, and how fast that changes. */
type Bend = { perX: Point; perY: Point; shift: Point };

const FLAT: Bend = { perX: { x: 0, y: 0 }, perY: { x: 0, y: 0 }, shift: { x: 0, y: 0 } };

/**
 * Each corner mark says where it is and also how it leans, so a curled page is mapped by a smooth
 * surface that passes through all of them (a bicubic Hermite patch), not as if it were flat.
 */
export function mapPage({
  corners,
  found,
}: {
  /** Where each corner mark is printed. */
  corners: readonly Box[];
  found: readonly FoundCorner[];
}): PageMap | null {
  const places = found.flatMap(({ index }) => cornersOf(corners[index]!));
  const seen = found.flatMap((mark) => mark.corners);
  const flat = fitHomography({ from: places, to: seen });
  const back = fitHomography({ from: seen, to: places });

  if (!flat || !back) {
    return null;
  }

  const bends = corners.map((box, index) => {
    const corner = found.find((other) => other.index === index);

    return (corner && bendAt({ back, box, corner })) ?? FLAT;
  });

  const start = middle(corners[0]!);
  const end = middle(corners[2]!);
  const width = end.x - start.x;
  const height = end.y - start.y;

  return (x, y) => {
    const across = curves((x - start.x) / width);
    const down = curves((y - start.y) / height);
    let shiftX = 0;
    let shiftY = 0;

    for (const [index, { perX, perY, shift }] of bends.entries()) {
      const column = index === 1 || index === 2 ? 1 : 0;
      const row = index >= 2 ? 1 : 0;
      const value = across.value[column] * down.value[row];
      const slopeX = across.slope[column] * down.value[row] * width;
      const slopeY = across.value[column] * down.slope[row] * height;

      shiftX += shift.x * value + perX.x * slopeX + perY.x * slopeY;
      shiftY += shift.y * value + perX.y * slopeX + perY.y * slopeY;
    }

    return mapPoint(flat, x + shiftX, y + shiftY);
  };
}

/** The four cubic curves that join two ends with set values and slopes. */
function curves(at: number) {
  const t = Math.min(Math.max(at, 0), 1);
  const rest = 1 - t;

  return {
    slope: [t * rest * rest, -t * t * rest] as const,
    value: [rest * rest * (1 + 2 * t), t * t * (1 + 2 * rest)] as const,
  };
}

function bendAt({
  back,
  box,
  corner,
}: {
  back: Homography;
  box: Box;
  corner: FoundCorner;
}): Bend | null {
  const own = fitHomography({ from: cornersOf(box), to: corner.corners });

  if (!own) {
    return null;
  }

  const shiftAt = (x: number, y: number): Point => {
    const seen = mapPoint(own, x, y);
    const flat = mapPoint(back, seen.x, seen.y);

    return { x: flat.x - x, y: flat.y - y };
  };

  const { x, y } = middle(box);
  const reach = box.width / 2;

  return {
    perX: slope(shiftAt(x - reach, y), shiftAt(x + reach, y), box.width),
    perY: slope(shiftAt(x, y - reach), shiftAt(x, y + reach), box.width),
    shift: shiftAt(x, y),
  };
}

function slope(before: Point, after: Point, length: number): Point {
  return { x: (after.x - before.x) / length, y: (after.y - before.y) / length };
}

function middle({ height, width, x, y }: Box): Point {
  return { x: x + width / 2, y: y + height / 2 };
}

function cornersOf({ height, width, x, y }: Box): Point[] {
  return [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
  ];
}

/** The page around one point, as if it were flat there. */
export type Spot = { across: Point; down: Point; middle: Point };

const SPOT_REACH = 3;

export function spotAt({ toPicture, x, y }: { toPicture: PageMap; x: number; y: number }): Spot {
  const width = 2 * SPOT_REACH;

  return {
    across: slope(toPicture(x - SPOT_REACH, y), toPicture(x + SPOT_REACH, y), width),
    down: slope(toPicture(x, y - SPOT_REACH), toPicture(x, y + SPOT_REACH), width),
    middle: toPicture(x, y),
  };
}

export function placeIn({ across, down, middle: center }: Spot, x: number, y: number): Point {
  return { x: center.x + across.x * x + down.x * y, y: center.y + across.y * x + down.y * y };
}
