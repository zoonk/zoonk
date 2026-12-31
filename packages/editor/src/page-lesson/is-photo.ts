import { type Pixels } from "./fit-ring";

const PARTS = 4;
/** What saving a picture smaller leaves on a color that was even. */
const EVEN = 1;
/** A photo on a plain white background stays under it, and a screenshot full of words over it. */
const MOST_EVEN = 0.6;

function isEven({ data }: Pixels, one: number, other: number): boolean {
  return [0, 1, 2].every(
    (part) => Math.abs((data[one + part] ?? 0) - (data[other + part] ?? 0)) <= EVEN,
  );
}

/**
 * Whether a picture was taken with a camera. A screen is mostly areas of one even color, and nothing
 * in front of a lens ever is.
 */
export function isPhoto(pixels: Pixels): boolean {
  const { height, width } = pixels;
  let even = 0;

  for (let y = 0; y < height - 1; y += 1) {
    for (let x = 0; x < width - 1; x += 1) {
      const at = (y * width + x) * PARTS;

      if (isEven(pixels, at, at + PARTS) && isEven(pixels, at, at + width * PARTS)) {
        even += 1;
      }
    }
  }

  return even / ((height - 1) * (width - 1)) < MOST_EVEN;
}
