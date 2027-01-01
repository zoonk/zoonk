import { type Pixels } from "./fit-ring";

const PARTS = 4;
/** What saving a picture smaller leaves on a color that was even. */
const NEAR = 6;
/** Of a color for each pixel. A camera never sees one even color, and a screen is made of a few. */
const MANY_COLORS = 0.03;
/** A product on a white page stays over it, and a screen with photos in it under it. */
const ONE_PIECE = 0.94;

/** 1 for each pixel that isn't the background, which has the color more of them have than any other. */
function findDrawn({ data }: Pixels): { colors: number; drawn: Uint8Array } {
  const all = new Uint32Array(Uint8ClampedArray.from(data).buffer);
  const times = new Map<number, number>();
  let background = 0;
  let most = 0;

  for (const [place, color] of all.entries()) {
    const count = (times.get(color) ?? 0) + 1;
    times.set(color, count);

    if (count > most) {
      background = place * PARTS;
      most = count;
    }
  }

  const isDrawn = (at: number) =>
    [0, 1, 2].some(
      (part) => Math.abs((data[at + part] ?? 0) - (data[background + part] ?? 0)) > NEAR,
    );

  return {
    colors: times.size,
    drawn: Uint8Array.from(all, (_, place) => Number(isDrawn(place * PARTS))),
  };
}

/** How many pixels hold together from this one on, each counted once. */
function takePiece({ drawn, from, width }: { drawn: Uint8Array; from: number; width: number }) {
  const waiting = [from];
  let size = 0;

  while (waiting.length > 0) {
    const at = waiting.pop() ?? 0;

    if (drawn[at] === 1) {
      drawn[at] = 0;
      size += 1;
      waiting.push(at - width, at + width);

      if (at % width > 0) {
        waiting.push(at - 1);
      }

      if (at % width < width - 1) {
        waiting.push(at + 1);
      }
    }
  }

  return size;
}

/**
 * Whether a picture was taken with a camera. What isn't background in a photo is one piece, such as
 * a product on a table or a white page, and what isn't on a screen is many: words, buttons, lines.
 */
export function isPhoto(pixels: Pixels): boolean {
  const { colors, drawn } = findDrawn(pixels);

  if (colors < drawn.length * MANY_COLORS) {
    return false;
  }

  let all = 0;
  let largest = 0;

  for (const from of drawn.keys()) {
    const size = takePiece({ drawn, from, width: pixels.width });
    all += size;
    largest = Math.max(largest, size);
  }

  return largest > all * ONE_PIECE;
}
