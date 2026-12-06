// Numbers cards from a set's data file, in every size, scheme and language, without the harness:
//   node scripts/numbers.mjs --card films/next-16-5/numbers.js --out out/next-16-5
// Writes <out>/<lang>/<name>-<16x9|4x5>-<black|light>.png at 2x reduced with lanczos, and a 400 px copy of
// each in <out>/check/ for the feed check. Defaults to black; add --schemes light,dark for both. A card
// whose words overflow or reach past its margins fails the run with nothing saved.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const SIZES = { "16x9": [1600, 900], "4x5": [1080, 1350] };
const NAMES = { light: "light", dark: "black" };
const page = pathToFileURL(path.join(import.meta.dirname, "../engine/numbers.html"));

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .flatMap((arg, i, all) => (arg.startsWith("--") ? [[arg.slice(2), all[i + 1]]] : [])),
);
const list = (value, fallback) => (value ?? fallback).split(",");
if (!args.card || !args.out) {
  throw new Error("usage: node scripts/numbers.mjs --card films/<set>/numbers.js --out <dir>");
}
for (const [flag, value, allowed] of [
  ["formats", list(args.formats, "16x9,4x5"), Object.keys(SIZES)],
  ["schemes", list(args.schemes, "dark"), Object.keys(NAMES)],
]) {
  const unknown = value.filter((name) => !allowed.includes(name));
  if (unknown.length > 0)
    throw new Error(`--${flag} ${unknown.join(",")}: use ${allowed.join(", ")}`);
}

const card = pathToFileURL(path.resolve(args.card)).href;
const jobs = list(args.langs, "en,pt").flatMap((lang) =>
  list(args.formats, "16x9,4x5").flatMap((fmt) =>
    list(args.schemes, "dark").map((scheme) => ({ fmt, lang, scheme })),
  ),
);

const browser = await chromium.launch({
  args: ["--force-color-profile=srgb", "--disable-lcd-text", "--font-render-hinting=none"],
});
const shots = [];
const failures = [];
try {
  for (const { fmt, lang, scheme } of jobs) {
    const [width, height] = SIZES[fmt];
    const context = await browser.newContext({ deviceScaleFactor: 2, viewport: { width, height } });
    const tab = await context.newPage();
    const errors = [];
    tab.on("pageerror", (error) => errors.push(error.message));
    await tab.goto(`${page}?${new URLSearchParams({ card, fmt, lang, scheme })}`);
    const problems = await tab.evaluate(() => window.__ready).catch((error) => [error.message]);
    const name = await tab.evaluate(() => window.NUMBERS?.name);
    const label = `${lang} ${fmt} ${NAMES[scheme]}`;
    for (const problem of new Set([...errors, ...problems])) failures.push(`${label}: ${problem}`);
    shots.push({ height, lang, name, png: await tab.screenshot(), width, fmt, scheme });
    await context.close();
  }
} finally {
  await browser.close();
}
if (failures.length > 0) throw new Error(`Nothing saved:\n${failures.join("\n")}`);

const shrink = (input, out, scale) =>
  execFileSync(
    "ffmpeg",
    ["-y", "-loglevel", "error", "-i", "-", "-vf", `scale=${scale}:flags=lanczos`, out],
    { input },
  );
for (const { fmt, height, lang, name, png, scheme, width } of shots) {
  const file = `${name}-${fmt}-${NAMES[scheme]}.png`;
  const out = path.join(args.out, lang, file);
  mkdirSync(path.dirname(out), { recursive: true });
  mkdirSync(path.join(args.out, "check"), { recursive: true });
  shrink(png, out, `${width}:${height}`);
  shrink(png, path.join(args.out, "check", `${lang}-${file}`), "400:-1");
  console.log(out);
}
