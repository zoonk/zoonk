/* oxlint-disable no-magic-numbers -- Print levels and edge widths, set by eye. */
/**
 * Turns a photo with its background removed into a paper cutout: black and white, hard contrast and
 * a white edge, as if someone had cut it from a magazine.
 *
 *   node film/cutouts/cutout.mts <transparent.png> <name>
 *
 * Any background remover makes the transparent PNG. Add the photo's source to `photos.json`: only
 * public-domain and CC0 photos go in, so every film can use them anywhere.
 */
import { join, resolve } from "node:path";
import sharp from "sharp";

const LONG_SIDE = 1400;
const EDGE = 9;
const MARGIN = 26;

const [source, name] = process.argv.slice(2);

if (!source || !name) {
  throw new Error("Usage: node film/cutouts/cutout.mts <transparent.png> <name>");
}

const cut = await sharp(resolve(source))
  .resize({ fit: "inside", height: LONG_SIDE, width: LONG_SIDE })
  .extend({ background: "#0000", bottom: MARGIN, left: MARGIN, right: MARGIN, top: MARGIN })
  .png()
  .toBuffer();

const { height, width } = await sharp(cut).metadata();
const alpha = await sharp(cut).extractChannel("alpha").toBuffer();

/** The photo's outline, `grow` pixels wider and cut smoothly, as scissors would. */
const outline = (grow: number) =>
  sharp(alpha)
    .blur(Math.max(1.5, grow))
    .linear(9, grow > 0 ? -9 * 28 : -9 * 118)
    .toColourspace("b-w")
    .png()
    .toBuffer();

const print = await sharp(cut)
  .flatten({ background: "#808080" })
  .greyscale()
  .normalise({ lower: 2, upper: 98 })
  .linear(1.18, -16)
  .sharpen({ sigma: 1.1 })
  .toColourspace("srgb")
  .removeAlpha()
  .png()
  .toBuffer();

const photo = await sharp(print)
  .joinChannel(await outline(0))
  .png()
  .toBuffer();

const paper = await sharp({ create: { background: "#fbfaf6", channels: 3, height, width } })
  .joinChannel(await outline(EDGE))
  .png()
  .toBuffer();

const out = join(import.meta.dirname, "photos", `${name}.webp`);

await sharp(paper)
  .composite([{ input: photo }])
  .webp({ alphaQuality: 90, quality: 82 })
  .toFile(out);

process.stdout.write(`${out}\n`);
