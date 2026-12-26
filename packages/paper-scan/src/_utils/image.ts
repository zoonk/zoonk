import { type GrayImage } from "../gray-image.ts";

export type Point = { x: number; y: number };

export function halve({ data, height, width }: GrayImage): GrayImage {
  const smallWidth = width >> 1;
  const smallHeight = height >> 1;
  const small = new Uint8Array(smallWidth * smallHeight);

  for (let y = 0; y < smallHeight; y++) {
    const top = 2 * y * width;
    const bottom = top + width;

    for (let x = 0; x < smallWidth; x++) {
      const left = 2 * x;

      small[y * smallWidth + x] =
        (data[top + left]! +
          data[top + left + 1]! +
          data[bottom + left]! +
          data[bottom + left + 1]! +
          2) >>
        2;
    }
  }

  return { data: small, height: smallHeight, width: smallWidth };
}

/** Pixel centers sit at whole coordinates. Outside the picture, the nearest edge pixel answers. */
export function sampleAt({ data, height, width }: GrayImage, x: number, y: number) {
  const inX = Math.min(Math.max(x, 0), width - 1.001);
  const inY = Math.min(Math.max(y, 0), height - 1.001);
  const left = Math.floor(inX);
  const top = Math.floor(inY);
  const fx = inX - left;
  const fy = inY - top;
  const at = top * width + left;

  return (
    (data[at]! * (1 - fx) + data[at + 1]! * fx) * (1 - fy) +
    (data[at + width]! * (1 - fx) + data[at + width + 1]! * fx) * fy
  );
}
