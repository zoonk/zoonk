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
const WHITE = 255;

/** Added when a shade is scaled, so 254.99 lands on 255 instead of being cut to 254. */
const ROUNDING = 0.5;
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

function shrinkDrawingToLeaveRows({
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

/** A corner of the sheet, read to find its paper's shade. */
const PAPER_SAMPLE = 16;

function findMostCommon(levels: Uint8Array): number {
  const counts = new Map<number, number>();

  for (const level of levels) {
    counts.set(level, (counts.get(level) ?? 0) + 1);
  }

  return [...counts.entries()].toSorted(([, first], [, second]) => second - first)[0]?.[0] ?? WHITE;
}

/**
 * The model's white is a shade off, which shows as a box on a white screen. Returns what lifts the
 * sheet's paper to true white, or null when it's already white or its corner holds ink.
 */
async function measurePaperLift({
  image,
  picture,
}: {
  image: Uint8Array;
  picture: Size;
}): Promise<number | null> {
  const sample = await sharp(image)
    .extract({
      height: Math.min(PAPER_SAMPLE, picture.height),
      left: 0,
      top: 0,
      width: Math.min(PAPER_SAMPLE, picture.width),
    })
    .greyscale()
    .raw()
    .toBuffer();

  const paper = findMostCommon(sample);
  return paper >= LIGHTEST_INK && paper < WHITE ? WHITE / paper : null;
}

/**
 * A drawn map as it's stored and shared: on true white paper, with the brand's mark in its bottom
 * right corner, as WebP.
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

  const [sheet, paperLift] = await Promise.all([
    missing > 0 ? shrinkDrawingToLeaveRows({ image, picture, rows: missing }) : image,
    measurePaperLift({ image, picture }),
  ]);

  const paper = paperLift ? sharp(sheet).linear(paperLift, ROUNDING) : sharp(sheet);

  return paper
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
