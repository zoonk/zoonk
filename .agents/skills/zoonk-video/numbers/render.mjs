/**
 * Cards from their data files, in every scheme and language:
 *
 *   node .agents/skills/zoonk-video/numbers/render.mjs --card <data file> [--card <another>] --out <folder>
 *     [--langs en,pt] [--schemes dark,light]
 *
 * Writes `<out>/<lang>/<name>-<black|light>.png` at 1600×900, drawn at 2x and reduced, with a 400 px copy
 * in `<out>/check/`. A card whose words overflow saves nothing.
 */
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { z } from "zod";

const [WIDTH, HEIGHT] = [1600, 900];
const NAMES = { dark: "black", light: "light" };
const CHECK_WIDTH = 400;

const { values } = parseArgs({
  options: {
    card: { multiple: true, type: "string" },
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
const cards = values.card.map((file) => pathToFileURL(resolve(file)).href);
const page = pathToFileURL(join(import.meta.dirname, "card.html")).href;
const schemes = z.array(z.enum(["dark", "light"])).parse(values.schemes.split(","));

const jobs = cards.flatMap((card) =>
  values.langs.split(",").flatMap((lang) => schemes.map((scheme) => ({ card, lang, scheme }))),
);

const browser = await chromium.launch({ args: ["--force-color-profile=srgb"] });
const shots = [];
const failures = [];

try {
  for (const { card, lang, scheme } of jobs) {
    const viewport = { height: HEIGHT, width: WIDTH };
    const tab = await browser.newPage({ deviceScaleFactor: 2, viewport });
    await tab.goto(`${page}?${new URLSearchParams({ card, lang, scheme })}`);

    const problems = z.array(z.string()).parse(await tab.evaluate("window.__ready"));
    const name = z.string().parse(await tab.evaluate("window.NUMBERS.name"));
    failures.push(...problems.map((problem) => `${name} ${lang} ${scheme}: ${problem}`));
    const file = `${name}-${NAMES[scheme]}.png`;
    shots.push({ file, image: await tab.screenshot(), lang });
    await tab.close();
  }
} finally {
  await browser.close();
}

const files = shots.map(({ file, lang }) => join(lang, file));
const repeated = files.filter((file, index) => files.indexOf(file) !== index);
failures.push(...repeated.map((file) => `${file} is drawn twice: give each card its own name`));

if (failures.length > 0) {
  throw new Error(`Nothing saved:\n${failures.join("\n")}`);
}

await mkdir(join(out, "check"), { recursive: true });

await Promise.all(
  shots.map(async ({ file, image, lang }) => {
    await mkdir(join(out, lang), { recursive: true });

    await Promise.all([
      sharp(image)
        .resize(WIDTH, HEIGHT)
        .toFile(join(out, lang, file)),
      sharp(image)
        .resize(CHECK_WIDTH)
        .toFile(join(out, "check", `${lang}-${file}`)),
    ]);

    process.stdout.write(`${join(out, lang, file)}\n`);
  }),
);
