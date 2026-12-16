import sharp from "sharp";

export const BYTES_PER_PIXEL = 4;

/** A channel that moves by this much or less looks the same. */
export const UNSEEN_LEVELS = 2;

export type Box = { height: number; width: number; x: number; y: number };

export async function readPixels(image: Buffer | string) {
  const { data, info } = await sharp(image)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  return { data, height: info.height, width: info.width };
}

export type Pixels = Awaited<ReturnType<typeof readPixels>>;

export function offsetOf(image: Pixels, x: number, y: number): number | undefined {
  return x >= 0 && y >= 0 && x < image.width && y < image.height
    ? (y * image.width + x) * BYTES_PER_PIXEL
    : undefined;
}
