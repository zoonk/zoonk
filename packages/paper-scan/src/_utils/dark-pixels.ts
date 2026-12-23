import { type GrayImage } from "../gray-image.ts";

const TILE = 4;
const MIN_CONTRAST = 24;
const DARK_SHARE = 0.33;

/**
 * 1 where a pixel is darker than a third of the way from the darkest to the brightest near it. A
 * flat area counts as light. The cut sits low so paper stays light beside a window, and most hands
 * stay light beside ink.
 */
export function findDarkPixels({ data, height, width }: GrayImage) {
  const dark = new Uint8Array(width * height);
  const columns = Math.floor(width / TILE);
  const rows = Math.floor(height / TILE);
  const { high, low } = tileRange({ columns, data, rows, width });
  const darkest = spread({ columns, pick: Math.min, rows, tiles: low });
  const brightest = spread({ columns, pick: Math.max, rows, tiles: high });

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const tile = row * columns + column;
      const contrast = brightest[tile]! - darkest[tile]!;
      const limit = darkest[tile]! + Math.ceil(contrast * DARK_SHARE);

      if (contrast >= MIN_CONTRAST && low[tile]! < limit) {
        const start = row * TILE * width + column * TILE;

        for (let i = start; i < start + TILE * width; i += width) {
          dark[i] = data[i]! < limit ? 1 : 0;
          dark[i + 1] = data[i + 1]! < limit ? 1 : 0;
          dark[i + 2] = data[i + 2]! < limit ? 1 : 0;
          dark[i + 3] = data[i + 3]! < limit ? 1 : 0;
        }
      }
    }
  }

  clearBorder({ dark, height, width });

  return dark;
}

function tileRange({
  columns,
  data,
  rows,
  width,
}: {
  columns: number;
  data: Uint8Array;
  rows: number;
  width: number;
}) {
  const low = new Uint8Array(columns * rows).fill(255);
  const high = new Uint8Array(columns * rows);

  // Every other line is enough: anything a card needs is wider than one pixel.
  for (let y = 0; y < rows * TILE; y += 2) {
    const line = y * width;
    const tiles = Math.floor(y / TILE) * columns;

    for (let column = 0; column < columns; column++) {
      const at = line + column * TILE;
      const one = data[at]!;
      const two = data[at + 1]!;
      const three = data[at + 2]!;
      const four = data[at + 3]!;
      const lowLeft = one < two ? one : two;
      const lowRight = three < four ? three : four;
      const highLeft = one < two ? two : one;
      const highRight = three < four ? four : three;
      const min = lowLeft < lowRight ? lowLeft : lowRight;
      const max = highLeft < highRight ? highRight : highLeft;
      const tile = tiles + column;

      if (min < low[tile]!) {
        low[tile] = min;
      }

      if (max > high[tile]!) {
        high[tile] = max;
      }
    }
  }

  return { high, low };
}

/** Each tile's darkest or brightest among itself and the eight around it. */
function spread({
  columns,
  pick,
  rows,
  tiles,
}: {
  columns: number;
  pick: (...values: number[]) => number;
  rows: number;
  tiles: Uint8Array;
}) {
  const across = new Uint8Array(tiles.length);
  const both = new Uint8Array(tiles.length);

  for (let i = 0; i < tiles.length; i++) {
    const column = i % columns;
    const value = tiles[i]!;

    across[i] = pick(
      value,
      column > 0 ? tiles[i - 1]! : value,
      column < columns - 1 ? tiles[i + 1]! : value,
    );
  }

  for (let i = 0; i < tiles.length; i++) {
    const value = across[i]!;

    both[i] = pick(
      value,
      i >= columns ? across[i - columns]! : value,
      i < (rows - 1) * columns ? across[i + columns]! : value,
    );
  }

  return both;
}

function clearBorder({ dark, height, width }: { dark: Uint8Array; height: number; width: number }) {
  dark.fill(0, 0, width);
  dark.fill(0, (height - 1) * width);

  for (let y = 0; y < height; y++) {
    dark[y * width] = 0;
    dark[y * width + width - 1] = 0;
  }
}
