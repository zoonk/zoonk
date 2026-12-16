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
const PAPER = "#fff";

type Size = { height: number; width: number };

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

/** The rows above the bottom edge the drawing leaves blank where the mark goes. */
async function measureBlankCorner({
  image,
  left,
  picture,
  rows,
}: {
  image: Uint8Array;
  left: number;
  picture: Size;
  rows: number;
}): Promise<number> {
  const width = picture.width - left;

  const pixels = await sharp(image)
    .extract({ height: rows, left, top: picture.height - rows, width })
    .greyscale()
    .raw()
    .toBuffer();

  return countBlankRowsFromBottom({ pixels, rows, width });
}

/** The whole drawing a little smaller, on the same sheet, with `rows` of paper under it. */
function makeRoomUnder({
  image,
  picture,
  rows,
}: {
  image: Uint8Array;
  picture: Size;
  rows: number;
}): Promise<Buffer> {
  const height = picture.height - rows;
  const width = Math.round((picture.width * height) / picture.height);
  const sides = picture.width - width;

  return sharp(image)
    .resize({ fit: "fill", height, width })
    .extend({
      background: PAPER,
      bottom: rows,
      left: Math.floor(sides / 2),
      right: Math.ceil(sides / 2),
    })
    .png()
    .toBuffer();
}

/**
 * A drawn map as it's stored and shared: the brand's mark in its bottom right corner, as WebP.
 * The mark sits centered in the blank strip the drawing leaves under its summary and shrinks with
 * a short strip. A drawing that leaves less than the smallest mark needs is drawn a little smaller
 * to make the room, so the mark never covers the map.
 */
export async function finishMindMapPicture(image: Uint8Array): Promise<Buffer> {
  const picture = await sharp(image).metadata();
  const toPixels = (size: number) => Math.max(1, Math.round((size * picture.width) / DRAWN_WIDTH));

  const width = Math.min(picture.width, Math.ceil(toPixels(MARK_HEIGHT) * BRAND_MARK_ASPECT));
  const left = picture.width - Math.min(toPixels(SIDE_INSET), picture.width - width) - width;
  const clearance = toPixels(CLEARANCE);
  const smallestStrip = toPixels(SMALLEST_MARK_HEIGHT) + 2 * clearance;

  const blank = await measureBlankCorner({
    image,
    left,
    picture,
    rows: Math.min(picture.height, toPixels(TALLEST_STRIP)),
  });

  const missing = Math.min(Math.max(0, smallestStrip - blank), picture.height - 1);
  const strip = blank + missing;
  const height = Math.max(1, Math.min(toPixels(MARK_HEIGHT), strip - 2 * clearance));

  const sheet = missing > 0 ? await makeRoomUnder({ image, picture, rows: missing }) : image;

  return sharp(sheet)
    .composite([
      {
        input: drawBrandMark({ height, width }),
        left,
        top: picture.height - Math.round((strip + height) / 2),
      },
    ])
    .webp({ quality: DEFAULT_IMAGE_QUALITY })
    .toBuffer();
}
