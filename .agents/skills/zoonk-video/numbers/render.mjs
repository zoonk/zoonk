/**
 * Numbers cards from a data file, in every size, scheme and language:
 *
 *   node .agents/skills/zoonk-video/numbers/render.mjs --card <data file> --out <folder>
 *     [--langs en,pt] [--formats 16x9,4x5] [--schemes dark,light]
 *
 * Writes `<out>/<lang>/<name>-<size>-<black|light>.png`, drawn at 2x and reduced to its exact size,
 * with a 400 px copy in `<out>/check/`. A card whose words overflow saves nothing.
 */
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { z } from "zod";

const SIZES = { "16x9": [1600, 900], "4x5": [1080, 1350] };
const NAMES = { dark: "black", light: "light" };
const CHECK_WIDTH = 400;

const { values } = parseArgs({
  options: {
    card: { type: "string" },
    formats: { default: "16x9,4x5", type: "string" },
    langs: { default: "en,pt", type: "string" },
    out: { type: "string" },
    schemes: { default: "dark", type: "string" },
  },
});

if (!values.card || !values.out) {
  throw new Error(
    "Usage: node .agents/skills/zoonk-video/numbers/render.mjs --card <file> --out <folder>",
  );
}

const out = resolve(values.out);
const card = pathToFileURL(resolve(values.card)).href;
const page = pathToFileURL(join(import.meta.dirname, "card.html")).href;
const formats = z.array(z.enum(["16x9", "4x5"])).parse(values.formats.split(","));
const schemes = z.array(z.enum(["dark", "light"])).parse(values.schemes.split(","));

const jobs = values.langs
  .split(",")
  .flatMap((lang) =>
    formats.flatMap((format) => schemes.map((scheme) => ({ format, lang, scheme }))),
  );

const browser = await chromium.launch({ args: ["--force-color-profile=srgb"] });
const shots = [];
const failures = [];

try {
  for (const { format, lang, scheme } of jobs) {
    const [width, height] = SIZES[format];
    const tab = await browser.newPage({ deviceScaleFactor: 2, viewport: { height, width } });
    await tab.goto(`${page}?${new URLSearchParams({ card, fmt: format, lang, scheme })}`);

    const problems = z.array(z.string()).parse(await tab.evaluate("window.__ready"));
    const name = z.string().parse(await tab.evaluate("window.NUMBERS.name"));
    failures.push(...problems.map((problem) => `${lang} ${format} ${scheme}: ${problem}`));
    const file = `${name}-${format}-${NAMES[scheme]}.png`;
    shots.push({ file, image: await tab.screenshot(), lang, size: SIZES[format] });
    await tab.close();
  }
} finally {
  await browser.close();
}

if (failures.length > 0) {
  throw new Error(`Nothing saved:\n${failures.join("\n")}`);
}

await mkdir(join(out, "check"), { recursive: true });

await Promise.all(
  shots.map(async ({ file, image, lang, size: [width, height] }) => {
    await mkdir(join(out, lang), { recursive: true });

    await Promise.all([
      sharp(image)
        .resize(width, height)
        .toFile(join(out, lang, file)),
      sharp(image)
        .resize(CHECK_WIDTH)
        .toFile(join(out, "check", `${lang}-${file}`)),
    ]);

    process.stdout.write(`${join(out, lang, file)}\n`);
  }),
);
