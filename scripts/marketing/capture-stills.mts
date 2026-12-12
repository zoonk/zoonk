/* oxlint-disable no-console -- A CLI that reports what it captured. */
/**
 * Captures the public pages' pictures of real product screens from Main's demo routes, in every
 * language and theme: each plate's capture at the plate's own size (`PLATES`) on a laptop, a
 * tablet and a phone, content only (the page draws the frame, the ring and the stage). It also
 * lifts the example mind maps' paper to true white. Run it against a production server started
 * with `ZOONK_NO_AI_SPEND=1 pnpm start main`; the demo routes call no model.
 *
 * pnpm --filter main marketing:stills --base <Main's URL> [--screen <id>] [--locale <code>]
 */
import { execFileSync } from "node:child_process";
import { readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import { z } from "zod";
import { getPlateCrop } from "../../apps/main/src/lib/public/plate-stills.ts";
import { SUPPORTED_LOCALES } from "../../packages/utils/src/locale.ts";
import { capturePlate, plateJobs, whitenMindMaps } from "./capture-plates.mts";
import { MAIN } from "./still-capture.mts";

const STILLS = join(MAIN, "public/marketing/stills");

const MANIFEST = join(MAIN, "src/lib/public/examples/stills.json");

const AT_ONCE = 6;

const stillFileSchema = z.object({
  height: z.number(),
  planRows: z
    .object({ following: z.number(), lesson: z.number(), practice: z.number(), review: z.number() })
    .optional(),
  src: z.string(),
  width: z.number(),
});
/** A plate's capture is named by its size (`w470`, or `w470x400` when cut). */
const cropsSchema = z.record(z.string(), stillFileSchema);
const shotsSchema = z.object({ dark: cropsSchema, light: cropsSchema });
const manifestSchema = z.record(z.string(), z.record(z.string(), shotsSchema));

type Manifest = z.infer<typeof manifestSchema>;

const { values } = parseArgs({
  options: {
    base: { type: "string" },
    locale: { multiple: true, type: "string" },
    screen: { multiple: true, type: "string" },
  },
});

/**
 * The files in the folders of the screens just taken that the manifest no longer lists: a plate
 * removed, or one whose width or cut changed.
 */
async function dropUnlisted(manifest: Manifest, screens: readonly string[]) {
  const listed = new Set(
    Object.values(manifest).flatMap((locales) =>
      Object.values(locales).flatMap((shots) =>
        [shots.light, shots.dark].flatMap((crops) => Object.values(crops).map((file) => file.src)),
      ),
    ),
  );

  const folders = await Promise.all(
    screens.map(async (screen) => {
      const files = await readdir(join(STILLS, screen)).catch((): string[] => []);
      return files.map((file) => `${screen}/${file}`);
    }),
  );

  const unlisted = folders.flat().filter((file) => !listed.has(`/marketing/stills/${file}`));
  await Promise.all(unlisted.map((file) => rm(join(STILLS, file), { force: true })));
}

async function folderBytes(): Promise<number> {
  const files = await readdir(STILLS, { recursive: true });
  const stats = await Promise.all(files.map((file) => stat(join(STILLS, file))));
  const sizes = stats.map((file) => file.size);
  return sizes.reduce((sum, size) => sum + size, 0);
}

async function main() {
  if (!values.base) {
    throw new Error("Pass --base with the running Main's URL.");
  }

  const chosen = values.screen ? new Set(values.screen) : null;
  const locales = values.locale ?? [...SUPPORTED_LOCALES];
  const everything = !chosen && !values.locale;

  if (everything) {
    await rm(STILLS, { force: true, recursive: true });
  }

  const manifest: Manifest = everything
    ? {}
    : manifestSchema.parse(JSON.parse(await readFile(MANIFEST, "utf8").catch(() => "{}")));

  const plates = plateJobs(chosen).flatMap((job) => locales.map((locale) => ({ ...job, locale })));
  const screens = [...new Set(plates.map((job) => job.screen))];

  // Each run writes a screen's captures afresh in the languages it takes.
  for (const screen of screens) {
    for (const locale of locales) {
      manifest[screen] = { ...manifest[screen], [locale]: { dark: {}, light: {} } };
    }
  }

  const browser = await chromium.launch();

  const capture = async (job: (typeof plates)[number]) => {
    const options = { ...job, base: values.base ?? "", browser };

    const [light, dark] = await Promise.all([
      capturePlate({ ...options, theme: "light" }),
      capturePlate({ ...options, theme: "dark" }),
    ]);

    const crop = getPlateCrop(job.size);
    const shots = manifest[job.screen]?.[job.locale];

    if (!shots) {
      throw new Error(`${job.locale}/${job.screen} has no place in the manifest`);
    }

    shots.light[crop] = light;
    shots.dark[crop] = dark;
    console.log(`${job.screen} ${job.locale} ${crop}`);
  };

  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let job = plates.shift(); job; job = plates.shift()) {
        // oxlint-disable-next-line no-await-in-loop -- A fixed number of browser pages at once.
        await capture(job);
      }
    }),
  );

  await browser.close();
  await dropUnlisted(manifest, screens);
  await whitenMindMaps();

  const sorted = Object.fromEntries(
    Object.entries(manifest)
      .toSorted(([a], [b]) => a.localeCompare(b))
      .map(([screen, shots]) => [
        screen,
        Object.fromEntries(Object.entries(shots).toSorted(([a], [b]) => a.localeCompare(b))),
      ]),
  );

  await writeFile(MANIFEST, `${JSON.stringify(sorted, null, 2)}\n`);
  execFileSync("pnpm", ["exec", "oxfmt", MANIFEST], { stdio: "inherit" });
  console.log(`Stills: ${(await folderBytes()) / 1024 / 1024} MiB under public/marketing/stills`);
}

await main();
