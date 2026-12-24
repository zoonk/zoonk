import sharp, { type Sharp } from "sharp";
import { optimizeImage } from "../../images/optimize-image";
import { openIco } from "./read-ico";

/** Twice what the largest mark on a page draws. */
const EDGE = 512;
/** A picture that opens to more than this would take the server's memory. */
const MOST_PIXELS = 50_000_000;
/** The density an SVG's own size is written for, and the most sharp takes. */
const DENSITY = { max: 100_000, own: 72 };
const MAX_SVG_BYTES = 500_000;
/** Neither compressed nor in another encoding, so what we check is what the renderer reads. */
const PLAIN_XML = /^\s*<(?!\?xml[^>]*encoding\s*=\s*["'](?!utf-8["']))/iu;
/**
 * Stacked filters hold the renderer for minutes, and nothing stops it once it starts. The rest are
 * ways to bring one in unseen: a picture or a style sheet inside it, an entity or an escape.
 */
const SVG_FILTER = /filter|image|stylesheet|@import|<!entity|&#|\\|\0/iu;

const SAMPLE_EDGE = 64;
const CHANNELS = 4;
const VISIBLE = 128;
const LIGHT = 225;
const WHITE = 250;
/** Room around a drawing with no background of its own, so the tile's round corners don't cut it. */
const MARGIN = 0.12;
/** An icon with round corners of its own covers at least this much of its square; a circle less. */
const FULL = 0.85;
const SQUARE_STRETCH = 1.1;
/** Behind a white drawing, which wouldn't show on the tile's white. */
const DARK = "#18181b";

export type Logo = {
  image: Buffer;
  /** The longer side of the drawing itself, in the file's own pixels; endless for an SVG. */
  edge: number;
  /** How many times longer its long side is. */
  stretch: number;
};

type Pixel = { alpha: number; blue: number; green: number; red: number };

async function readPixels(picture: Sharp): Promise<Pixel[]> {
  const data = await picture.ensureAlpha().toColourspace("srgb").raw().toBuffer();

  return Array.from({ length: data.length / CHANNELS }, (_, index) => {
    const [red = 0, green = 0, blue = 0, alpha = 0] = data.subarray(index * CHANNELS);
    return { alpha, blue, green, red };
  });
}

function isAtLeast({ blue, green, red }: Pixel, level: number): boolean {
  return Math.min(red, green, blue) >= level;
}

function isCostlySvg(file: Uint8Array): boolean {
  const text = new TextDecoder().decode(file);
  return file.length > MAX_SVG_BYTES || !PLAIN_XML.test(text) || SVG_FILTER.test(text);
}

async function open(file: Uint8Array, limitInputPixels: number) {
  const picture = await openIco(file);

  if (!picture) {
    throw new Error("An icon file with no picture we can open");
  }

  const limits = { limitInputPixels };
  const { format, height, width } = await sharp(picture, limits).metadata();

  if (format !== "svg") {
    return { isVector: false, picture: sharp(picture, limits).autoOrient() };
  }

  if (isCostlySvg(picture)) {
    throw new Error("An SVG that could take too long to draw");
  }

  const density = Math.min((DENSITY.own * EDGE) / Math.max(height, width), DENSITY.max);
  return { isVector: true, picture: sharp(picture, { ...limits, density }) };
}

/** The drawing without the empty space around it: see-through or white, never a color of its own. */
async function trim(picture: Sharp) {
  const whole = await picture.ensureAlpha().toColourspace("srgb").png().toBuffer();
  const corner = sharp(whole).extract({ height: 1, left: 0, top: 0, width: 1 });
  const [pixel] = await readPixels(corner);
  const isClear = !pixel || pixel.alpha < VISIBLE;

  if (!isClear && !isAtLeast(pixel, WHITE)) {
    return { drawing: whole, isClear, isOpen: false };
  }

  const drawing = await sharp(whole)
    .trim({ background: isClear ? "#00000000" : "#ffffff" })
    .png()
    .toBuffer();

  return { drawing, isClear, isOpen: true };
}

async function measure(drawing: Buffer) {
  const { height, width } = await sharp(drawing).metadata();

  const pixels = await readPixels(sharp(drawing).resize(SAMPLE_EDGE, SAMPLE_EDGE, { fit: "fill" }));

  const visible = pixels.filter(({ alpha }) => alpha >= VISIBLE);

  return {
    coverage: visible.length / pixels.length,
    isLight: visible.every((pixel) => isAtLeast(pixel, LIGHT)),
    long: Math.max(height, width),
    stretch: Math.max(height, width) / Math.min(height, width),
  };
}

/**
 * A company's picture as its square mark draws it, on white. One with a background of its own fills
 * the square; any other is centered in it.
 */
export async function drawLogo(file: Uint8Array, maxPixels = MOST_PIXELS): Promise<Logo> {
  const { isVector, picture } = await open(file, maxPixels);
  const { drawing, isClear, isOpen } = await trim(picture);
  const { coverage, isLight, long, stretch } = await measure(drawing);

  if (coverage === 0 || (isLight && !isClear)) {
    throw new Error("A picture with nothing to see on white");
  }

  const hasOwnCorners = isClear && coverage >= FULL && stretch < SQUARE_STRETCH;
  const isFull = !isOpen || hasOwnCorners;
  const room = isFull ? EDGE : Math.round(EDGE * (1 - 2 * MARGIN));

  const { data: fitted, info } = await sharp(drawing)
    .resize({ fit: "inside", height: room, width: room, withoutEnlargement: true })
    .png()
    .toBuffer({ resolveWithObject: true });

  const side = Math.round((Math.max(info.height, info.width) * EDGE) / room);

  const square = await sharp(fitted)
    .extend({
      background: "#00000000",
      bottom: Math.floor((side - info.height) / 2),
      left: Math.ceil((side - info.width) / 2),
      right: Math.floor((side - info.width) / 2),
      top: Math.ceil((side - info.height) / 2),
    })
    .png()
    .toBuffer();

  const { data, error } = await optimizeImage({
    background: isClear && isLight ? DARK : "#ffffff",
    image: square,
  });

  if (error) {
    throw error;
  }

  return { edge: isVector ? Number.POSITIVE_INFINITY : long, image: data, stretch };
}
