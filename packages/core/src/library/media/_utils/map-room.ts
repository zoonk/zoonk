import "server-only";
import sharp from "sharp";
import { type Box } from "./picture-labels";

type Point = { x: number; y: number };
type Size = { height: number; width: number };

/** How much of a box lies on a part of the map, from 0 to 1. */
export type MapRoom = (box: Box) => number;

/** Room is measured on a smaller picture, which is close enough for text and far faster. */
const SCALE = 4;

const HALF_BRIGHT = 128;

const STEP = 8;

/** Text may cross a pond or a thin river inlet, never a coast or a border. */
const MOSTLY = 0.96;

/** The room text keeps from its place's edge: as much as it can, and little only when it must. */
const MARGINS = { large: 40, medium: 28, small: 18, tight: 10 } as const;

export const TEXT_ROOM = {
  little: [MARGINS.tight],
  plenty: [MARGINS.large, MARGINS.medium, MARGINS.small],
} as const;

/** Room between one label and the next, or a mark. */
const APART = 8;

/** A label with a line keeps clear of the spot its line ends on, so the line shows. */
const POINTER_ROOM = 34;

/** Covering a colored place costs as much as a line this much longer. */
const COVER_COST = 500;

const LINE_SAMPLES = 24;

function grow({ box, by }: { box: Box; by: number }): Box {
  return { height: box.height + by * 2, width: box.width + by * 2, x: box.x - by, y: box.y - by };
}

export function boxAround({ at, size }: { at: Point; size: Size }): Box {
  return { ...size, x: at.x - size.width / 2, y: at.y - size.height / 2 };
}

export function isInside({ box, within }: { box: Box; within: Box }): boolean {
  return (
    box.x >= within.x &&
    box.y >= within.y &&
    box.x + box.width <= within.x + within.width &&
    box.y + box.height <= within.y + within.height
  );
}

function touches(first: Box, second: Box): boolean {
  return (
    first.x < second.x + second.width &&
    second.x < first.x + first.width &&
    first.y < second.y + second.height &&
    second.y < first.y + first.height
  );
}

export function isClear({ blocked, box }: { blocked: readonly Box[]; box: Box }): boolean {
  const room = grow({ box, by: APART });
  return !blocked.some((other) => touches(room, other));
}

function distance(first: Point, second: Point): number {
  return Math.hypot(first.x - second.x, first.y - second.y);
}

type Cells = { data: Uint8Array; height: number; width: number };

/** A table of running sums answers for any box at once. */
function toRoom({ data, height, width }: Cells): MapRoom {
  const row = width + 1;
  const sums = new Uint32Array(row * (height + 1));

  data.forEach((isRoom, index) => {
    const x = index % width;
    const y = Math.floor(index / width);

    sums[(y + 1) * row + x + 1] =
      isRoom +
      (sums[y * row + x + 1] ?? 0) +
      (sums[(y + 1) * row + x] ?? 0) -
      (sums[y * row + x] ?? 0);
  });

  return (box) => {
    const left = Math.floor(box.x / SCALE);
    const top = Math.floor(box.y / SCALE);
    const right = Math.ceil((box.x + box.width) / SCALE);
    const bottom = Math.ceil((box.y + box.height) / SCALE);

    if (left < 0 || top < 0 || right > width || bottom > height) {
      return 0;
    }

    const inside =
      (sums[bottom * row + right] ?? 0) -
      (sums[top * row + right] ?? 0) -
      (sums[bottom * row + left] ?? 0) +
      (sums[top * row + left] ?? 0);

    return inside / ((right - left) * (bottom - top));
  };
}

function readSize(canvas: Size): Size {
  return { height: Math.round(canvas.height / SCALE), width: Math.round(canvas.width / SCALE) };
}

/** Measures what `shapes` draws in white. */
export async function measureRoom({
  canvas,
  shapes,
}: {
  canvas: Size;
  shapes: string;
}): Promise<MapRoom> {
  const { height, width } = readSize(canvas);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" viewBox="0 0 ${String(canvas.width)} ${String(canvas.height)}"><rect width="100%" height="100%" fill="#000000"/>${shapes}</svg>`;
  const { data, info } = await sharp(Buffer.from(svg)).raw().toBuffer({ resolveWithObject: true });

  const cells = Uint8Array.from({ length: width * height }, (_, index) =>
    (data[index * info.channels] ?? 0) >= HALF_BRIGHT ? 1 : 0,
  );

  return toRoom({ data: cells, height, width });
}

/** Only the island, the lake or the sea a spot is in, so its name can't slide onto another. */
export function measurePatch({
  at,
  canvas,
  room,
}: {
  at: Point;
  canvas: Size;
  room: MapRoom;
}): MapRoom {
  const { height, width } = readSize(canvas);
  const data = new Uint8Array(width * height);
  const waiting = [{ x: Math.floor(at.x / SCALE), y: Math.floor(at.y / SCALE) }];

  for (let cell = waiting.pop(); cell; cell = waiting.pop()) {
    const { x, y } = cell;
    const isRoom = room({ height: SCALE, width: SCALE, x: x * SCALE, y: y * SCALE }) === 1;

    if (isRoom && data[y * width + x] === 0) {
      data[y * width + x] = 1;
      waiting.push({ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 });
    }
  }

  return toRoom({ data, height, width });
}

function spotsIn(box: Box): Point[] {
  const columns = Array.from({ length: Math.floor(box.width / STEP) }, (_, index) => index);
  const rows = Array.from({ length: Math.floor(box.height / STEP) }, (_, index) => index);

  return rows.flatMap((row) =>
    columns.map((column) => ({ x: box.x + column * STEP, y: box.y + row * STEP })),
  );
}

function nearest({ near, spots }: { near: Point; spots: readonly Point[] }): Point | null {
  return spots.reduce<Point | null>(
    (best, spot) => (best && distance(best, near) <= distance(spot, near) ? best : spot),
    null,
  );
}

/** The spot where the text lies wholly on its place, with the most room around it. */
export function findRoomInside({
  blocked,
  margins,
  near,
  reach = Infinity,
  room,
  share = MOSTLY,
  size,
  within,
}: {
  blocked: readonly Box[];
  margins: readonly number[];
  near: Point;
  reach?: number;
  room: MapRoom;
  share?: number;
  size: Size;
  within: Box;
}): Point | null {
  const spots = spotsIn(within).filter((at) => {
    const box = boxAround({ at, size });

    return (
      distance(at, near) <= reach &&
      isInside({ box, within }) &&
      room(box) >= share &&
      isClear({ blocked, box })
    );
  });

  const roomy = margins
    .map((by) => spots.filter((at) => room(grow({ box: boxAround({ at, size }), by })) >= share))
    .find((found) => found.length > 0);

  return nearest({ near, spots: roomy ?? [] });
}

/** A label on a narrow place may hang over the sea or plain land beside it, never another's color. */
const OWN_SHARE = 0.55;
const OTHER_SHARE = 0.03;

/** The place shows well around a label this much smaller than it. */
const ROOMY = 3;

/** The spot for a label laid on its own place, which runs past it but leaves most of it in sight. */
export function findRoomOver({
  blocked,
  covered,
  near,
  room,
  size,
  within,
}: {
  blocked: readonly Box[];
  covered: MapRoom;
  near: Point;
  room: MapRoom;
  size: Size;
  within: Box;
}): Point | null {
  if (room(within) * within.width * within.height < size.width * size.height * ROOMY) {
    return null;
  }

  const spots = spotsIn(within).filter((at) => {
    const box = boxAround({ at, size });
    const own = room(box);

    return (
      own >= OWN_SHARE &&
      covered(box) - own <= OTHER_SHARE &&
      isInside({ box, within }) &&
      isClear({ blocked, box })
    );
  });

  return nearest({ near, spots });
}

function crosses({ blocked, from, to }: { blocked: readonly Box[]; from: Point; to: Point }) {
  return Array.from({ length: LINE_SAMPLES }, (_, index) => {
    const share = index / LINE_SAMPLES;
    return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
  }).some((point) =>
    blocked.some(
      (box) =>
        point.x >= box.x &&
        point.x <= box.x + box.width &&
        point.y >= box.y &&
        point.y <= box.y + box.height,
    ),
  );
}

/** The nearest spot for a label whose line ends at `to`, off the colored places when it can be. */
export function findRoomBeside({
  blocked,
  covered,
  lines,
  size,
  to,
  within,
}: {
  blocked: readonly Box[];
  covered: MapRoom;
  lines: readonly Box[];
  size: Size;
  to: Point;
  within: Box;
}): Point | null {
  const end = grow({ box: { height: 0, width: 0, ...to }, by: POINTER_ROOM });

  const spots = spotsIn(within).flatMap((at) => {
    const box = boxAround({ at, size });

    const fits =
      isInside({ box, within }) &&
      !touches(box, end) &&
      isClear({ blocked: [...blocked, ...lines], box }) &&
      !crosses({ blocked, from: at, to });

    return fits ? [{ at, cost: distance(at, to) + covered(box) * COVER_COST }] : [];
  });

  return (
    spots.reduce<(typeof spots)[number] | null>(
      (best, spot) => (best && best.cost <= spot.cost ? best : spot),
      null,
    )?.at ?? null
  );
}

/** Small boxes along a line, so later labels keep off it. */
export function boxesAlong({ from, to }: { from: Point; to: Point }): Box[] {
  return Array.from({ length: LINE_SAMPLES }, (_, index) => {
    const share = index / LINE_SAMPLES;

    return {
      height: 2,
      width: 2,
      x: from.x + (to.x - from.x) * share,
      y: from.y + (to.y - from.y) * share,
    };
  });
}
