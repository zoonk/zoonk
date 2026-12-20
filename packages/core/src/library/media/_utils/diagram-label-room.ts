import "server-only";
import sharp from "sharp";
import { DiagramFlawError } from "./diagram-shapes";

type Box = { height: number; width: number; x: number; y: number };
type WrittenLabel = { box: Box; lineBoxes: readonly Box[]; style: "pill" | "plain"; text: string };

/** The color the drawing prompt gives a grid's lines. */
const GRID = { blue: 225, green: 213, red: 203 } as const;
const GRID_PIXEL = [GRID.red, GRID.green, GRID.blue];

/** How far a pixel's channels may stray from a color and still count as it: enough for smoothing, not for a pale surface. */
const COLOR_TOLERANCE = 8;

/** The room text written on a shape keeps from the shape's edge and from lines drawn on it. */
const TEXT_ROOM = { x: 8, y: 6 } as const;

/** The share of that room that may lie off the shape: a rounded corner's edge, never a letter. */
const OFF_SHAPE_SHARE = 0.01;

type Raster = { channels: number; data: Buffer; height: number; width: number };
type Pixel = { x: number; y: number };

function readPixel({ raster, x, y }: Pixel & { raster: Raster }): number[] {
  const start = (y * raster.width + x) * raster.channels;
  return [...raster.data.subarray(start, start + 3)];
}

function isNear(first: readonly number[], second: readonly number[]): boolean {
  return first.every(
    (channel, index) => Math.abs(channel - (second[index] ?? 0)) <= COLOR_TOLERANCE,
  );
}

/**
 * Whether a pixel belongs to the shape whose color is `under`: that color, or a grid's light line on
 * it and the soft edge the line blends into it, since a graph's numbers are written over its grid. A
 * pale surface is neither, so text that runs off a pale box onto white still counts as off it.
 */
function isOnShape({
  pixel,
  under,
}: {
  pixel: readonly number[];
  under: readonly number[];
}): boolean {
  const toGrid = GRID_PIXEL.map((grid, index) => grid - (under[index] ?? 0));
  const toPixel = pixel.map((channel, index) => channel - (under[index] ?? 0));
  const length = toGrid.reduce((sum, step) => sum + step * step, 0);
  const along = toGrid.reduce((sum, step, index) => sum + step * (toPixel[index] ?? 0), 0);
  const share = length === 0 ? 0 : Math.min(Math.max(along / length, 0), 1);
  const blend = under.map((channel, index) => channel + share * (toGrid[index] ?? 0));

  return isNear(pixel, blend);
}

/** The whole pixels from `from` to `to`, kept inside the picture. */
function span({ from, limit, to }: { from: number; limit: number; to: number }): number[] {
  const first = Math.max(0, Math.round(from));
  const last = Math.min(limit - 1, Math.round(to));
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => first + index);
}

/** How far the shape reaches from the center along one direction, up to `limit` pixels. */
function reach({
  center,
  limit,
  raster,
  step,
  under,
}: {
  center: Pixel;
  limit: number;
  raster: Raster;
  step: Pixel;
  under: readonly number[];
}): number {
  const steps = Array.from({ length: limit }, (_, index) => index + 1);

  const end = steps.find((distance) => {
    const x = center.x + step.x * distance;
    const y = center.y + step.y * distance;
    const inside = x >= 0 && y >= 0 && x < raster.width && y < raster.height;
    return !inside || !isOnShape({ pixel: readPixel({ raster, x, y }), under });
  });

  return (end ?? limit + 1) - 1;
}

function mostCommon(pixels: readonly number[][]): number[] {
  const counts = new Map<string, { count: number; pixel: number[] }>();

  pixels.forEach((pixel) => {
    const key = pixel.join(",");
    const seen = counts.get(key);
    counts.set(key, { count: (seen?.count ?? 0) + 1, pixel });
  });

  return [...counts.values()].reduce((best, next) => (next.count > best.count ? next : best)).pixel;
}

/** The pixels a box of text covers, with the room it keeps around it. */
function readRoom({ box, raster }: { box: Box; raster: Raster }): number[][] {
  const columns = span({
    from: box.x - TEXT_ROOM.x,
    limit: raster.width,
    to: box.x + box.width + TEXT_ROOM.x,
  });

  const rows = span({
    from: box.y - TEXT_ROOM.y,
    limit: raster.height,
    to: box.y + box.height + TEXT_ROOM.y,
  });

  return rows.flatMap((y) => columns.map((x) => readPixel({ raster, x, y })));
}

/**
 * What the label needs on its shape, and what the shape leaves it, when that's too little. Its shape
 * is the color most of its room lies on, so a grid line through its middle doesn't count as one, and
 * each line is held to its own width, so a short line may sit where a round shape narrows.
 */
function findSpill({ label, raster }: { label: WrittenLabel; raster: Raster }): string | null {
  const { box, lineBoxes, text } = label;
  const rooms = lineBoxes.map((lineBox) => readRoom({ box: lineBox, raster }));
  const under = mostCommon(rooms.flat());

  const spills = rooms.some(
    (pixels) =>
      pixels.filter((pixel) => !isOnShape({ pixel, under })).length >
      OFF_SHAPE_SHARE * pixels.length,
  );

  if (!spills) {
    return null;
  }

  const center = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
  const reachTo = (step: Pixel) => reach({ center, limit: raster.width, raster, step, under });

  const room = {
    height: reachTo({ x: 0, y: -1 }) + reachTo({ x: 0, y: 1 }) + 1,
    width: reachTo({ x: -1, y: 0 }) + reachTo({ x: 1, y: 0 }) + 1,
  };

  const name = `"${text.replaceAll("\n", " ")}"`;
  const width = Math.round(box.width);
  const height = Math.round(box.height);

  return room.width > width + TEXT_ROOM.x * 2 && room.height > height + TEXT_ROOM.y * 2
    ? `${name} has a line or another shape running through it`
    : `${name} is ${String(width)} wide and ${String(height)} high, and what it's written on leaves it ${String(room.width)} across and ${String(room.height)} down`;
}

/**
 * Text written on a shape stays on it: a box's name that runs past the box, or across a line or an
 * arrow drawn through it, reads as broken. The white canvas counts as a shape too.
 */
export async function assertWrittenOnTheirShapes({
  canvas,
  labels,
  shapes,
}: {
  canvas: { height: number; width: number };
  labels: readonly WrittenLabel[];
  shapes: string;
}): Promise<void> {
  const plain = labels.filter((label) => label.style === "plain");

  if (plain.length === 0) {
    return;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${String(canvas.width)}" height="${String(canvas.height)}"><rect width="100%" height="100%" fill="#ffffff"/>${shapes}</svg>`;

  const { data, info } = await sharp(Buffer.from(svg))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const raster = { channels: info.channels, data, height: info.height, width: info.width };
  const spills = plain.map((label) => findSpill({ label, raster })).filter(Boolean);

  if (spills.length > 0) {
    throw new DiagramFlawError(
      `labels run past the shape they're written on, or across a line: ${spills.join("; ")}. Size each such shape from its text, with 24 to spare on each side, break the text onto more lines, or move it clear of the line`,
    );
  }
}
