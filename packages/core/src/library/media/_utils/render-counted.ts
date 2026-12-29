import "server-only";
import { type ImageCanvas } from "@zoonk/ai/tasks/images/image-style";
import sharp from "sharp";

const CANVAS: Readonly<Record<ImageCanvas, { height: number; width: number }>> = {
  landscape: { height: 1024, width: 1536 },
  square: { height: 1024, width: 1024 },
};

const MARGIN = 64;
/** The room between two groups, as a share of a thing's own. */
const APART = 0.7;
/** The share of its place a thing fills, so no two touch. */
const FILL = 0.88;
/** The most in a row before a second one is easier to count. */
const ROW = { landscape: 4, square: 2 } as const;

type Block = { columns: number; count: number; rows: number };

/** As close to a square as it gets, or one row while a row is easy to take in. */
function toBlock({ canvas, count }: { canvas: ImageCanvas; count: number }): Block {
  const columns = count <= ROW[canvas] ? count : Math.ceil(Math.sqrt(count));
  return { columns, count, rows: Math.ceil(count / columns) };
}

function placeBlock({
  block: { columns, count },
  left,
  side,
  top,
}: {
  block: Block;
  left: number;
  side: number;
  top: number;
}) {
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    const inRow = Math.min(columns, count - row * columns);
    const indent = ((columns - inRow) * side) / 2;
    return { x: left + indent + (index % columns) * side, y: top + row * side };
  });
}

/** Exactly as many of one thing as a child has to count, all alike, in the groups they're told about. */
export async function renderCounted({
  canvas,
  groups,
  icon,
}: {
  canvas: ImageCanvas;
  groups: readonly number[];
  icon: Uint8Array;
}): Promise<Uint8Array> {
  const { height, width } = CANVAS[canvas];
  const blocks = groups.map((count) => toBlock({ canvas, count }));
  const columns = blocks.reduce((total, block) => total + block.columns, 0);
  const rows = Math.max(...blocks.map((block) => block.rows));
  const gaps = (blocks.length - 1) * APART;

  // Answers sit side by side, and one alone twice as big as each of two is picked for its size.
  const across = canvas === "square" ? Math.max(columns, ROW.square) : columns;

  const side = Math.floor(
    Math.min((width - MARGIN * 2) / (across + gaps), (height - MARGIN * 2) / rows),
  );

  const size = Math.floor(side * FILL);
  const start = (width - side * (columns + gaps)) / 2;

  const places = blocks.flatMap((block, index) => {
    const before = blocks.slice(0, index).reduce((total, { columns: own }) => total + own, 0);

    return placeBlock({
      block,
      left: start + (before + index * APART) * side,
      side,
      top: (height - block.rows * side) / 2,
    });
  });

  const one = await sharp(icon)
    .trim()
    .resize({ background: "#ffffff00", fit: "contain", height: size, width: size })
    .png()
    .toBuffer();

  const picture = await sharp({ create: { background: "#ffffff", channels: 3, height, width } })
    .composite(
      places.map(({ x, y }) => ({
        input: one,
        left: Math.round(x + (side - size) / 2),
        top: Math.round(y + (side - size) / 2),
      })),
    )
    .png()
    .toBuffer();

  return new Uint8Array(picture);
}
