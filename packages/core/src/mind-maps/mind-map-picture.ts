import "server-only";
import { DEFAULT_IMAGE_QUALITY } from "@zoonk/utils/upload";
import sharp from "sharp";
import { BRAND_MARK_ASPECT, drawBrandMark } from "./_utils/brand-mark";

/** Sizes are for a picture 1024 wide and scale with it. */
const DRAWN_WIDTH = 1024;
const MARK_HEIGHT = 20;
const SMALLEST_MARK_HEIGHT = 14;
const SIDE_INSET = 24;
const CLEARANCE = 4;

/** Past this the mark stops rising with the blank strip, so it stays in the corner. */
const TALLEST_STRIP = 48;

const LIGHTEST_INK = 235;

type MarkPlace = { height: number; left: number; top: number; width: number };

function countBlankRowsFromBottom({
  pixels,
  rows,
  width,
}: {
  pixels: Uint8Array;
  rows: number;
  width: number;
}): number {
  const lastInkedRow = Array.from({ length: rows }, (_, row) => rows - 1 - row).find((row) =>
    pixels.subarray(row * width, (row + 1) * width).some((pixel) => pixel < LIGHTEST_INK),
  );

  return lastInkedRow === undefined ? rows : rows - 1 - lastInkedRow;
}

/**
 * The bottom right corner, in the blank strip the drawing leaves under its summary: centered in
 * the strip, and smaller when the strip is short, so the mark never sits on the map's words.
 */
async function placeMark(image: Uint8Array): Promise<MarkPlace> {
  const { height: pictureHeight, width: pictureWidth } = await sharp(image).metadata();
  const toPixels = (size: number) => Math.max(1, Math.round((size * pictureWidth) / DRAWN_WIDTH));

  const fullWidth = Math.min(pictureWidth, Math.ceil(toPixels(MARK_HEIGHT) * BRAND_MARK_ASPECT));
  const inset = Math.min(toPixels(SIDE_INSET), pictureWidth - fullWidth);
  const left = pictureWidth - inset - fullWidth;
  const rows = Math.min(pictureHeight, toPixels(TALLEST_STRIP));

  const pixels = await sharp(image)
    .extract({ height: rows, left, top: pictureHeight - rows, width: pictureWidth - left })
    .greyscale()
    .raw()
    .toBuffer();

  const blank = countBlankRowsFromBottom({ pixels, rows, width: pictureWidth - left });
  const clearance = toPixels(CLEARANCE);

  const height = Math.min(
    pictureHeight,
    toPixels(MARK_HEIGHT),
    Math.max(toPixels(SMALLEST_MARK_HEIGHT), blank - 2 * clearance),
  );

  const strip = Math.min(pictureHeight, Math.max(blank, height + 2 * clearance));

  return { height, left, top: pictureHeight - Math.round((strip + height) / 2), width: fullWidth };
}

/** A drawn map as it's stored and shared: the brand's mark in its corner, as WebP. */
export async function finishMindMapPicture(image: Uint8Array): Promise<Buffer> {
  const { left, top, ...size } = await placeMark(image);

  return sharp(image)
    .composite([{ input: drawBrandMark(size), left, top }])
    .webp({ quality: DEFAULT_IMAGE_QUALITY })
    .toBuffer();
}
