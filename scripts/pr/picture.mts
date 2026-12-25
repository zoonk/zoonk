/* oxlint-disable no-console -- This CLI prints what it wrote. */
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";

const USAGE = `Usage: pnpm picture sheet <out.png> <in>... [--columns <n>] [--height <px>]
       pnpm picture crop <out.png> <in> <left>,<top>,<width>,<height> [--scale <n>]
       pnpm picture size <in>...

sheet  sets pictures side by side with a gap, each at the same height (the first one's by default)
crop   cuts a box out, enlarged by --scale; "full" as the width or height goes to the edge
--force writes over an output that exists
size   prints each picture's width and height`;

const GAP = 24;
const BACKGROUND = "#8a8f98";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    columns: { type: "string" },
    force: { type: "boolean" },
    height: { type: "string" },
    help: { type: "boolean" },
    scale: { default: "1", type: "string" },
  },
});

async function writeSheet(out: string, files: string[]) {
  const first = await sharp(files[0]).metadata();
  const height = Number(values.height ?? first.height);
  const columns = Number(values.columns ?? files.length);

  const pictures = await Promise.all(
    files.map((file) => sharp(file).resize({ height }).png().toBuffer({ resolveWithObject: true })),
  );

  const cell = Math.max(...pictures.map(({ info }) => info.width));
  const rows = Math.ceil(files.length / columns);

  return sharp({
    create: {
      background: BACKGROUND,
      channels: 3,
      height: rows * (height + GAP) + GAP,
      width: columns * (cell + GAP) + GAP,
    },
  })
    .composite(
      pictures.map(({ data }, index) => ({
        input: data,
        left: GAP + (index % columns) * (cell + GAP),
        top: GAP + Math.floor(index / columns) * (height + GAP),
      })),
    )
    .png()
    .toFile(out);
}

async function writeCrop(out: string, [file = "", box = ""]: string[]) {
  const picture = await sharp(file).metadata();
  const [left = 0, top = 0, width, height] = box.split(",").map(Number);
  const right = picture.width - left;
  const below = picture.height - top;

  const area = {
    height: Math.min(height || below, below),
    left,
    top,
    width: Math.min(width || right, right),
  };

  return sharp(file)
    .extract(area)
    .resize({ width: Math.round(area.width * Number(values.scale)) })
    .png()
    .toFile(out);
}

const [action, ...rest] = positionals;
const [out = "", ...sources] = action === "size" ? [] : rest;

/** `sheet a.png b.png` with the output forgotten would write over a picture it was asked to read. */
if (existsSync(out) && !values.force) {
  throw new Error(`${out} exists. The output comes first: name a new file, or pass --force.`);
}

if (action === "size" && rest.length > 0) {
  const sizes = await Promise.all(rest.map((file) => sharp(file).metadata()));

  console.log(
    sizes.map(({ height, width }, index) => `${rest[index]} ${width}×${height}`).join("\n"),
  );
} else if ((action === "sheet" || action === "crop") && sources.length > 0) {
  await mkdir(dirname(out), { recursive: true });
  const { height, width } = await (action === "sheet" ? writeSheet : writeCrop)(out, sources);
  console.log(`${resolve(out)} ${width}×${height}`);
} else {
  console.log(USAGE);
  process.exitCode = values.help ? 0 : 1;
}
