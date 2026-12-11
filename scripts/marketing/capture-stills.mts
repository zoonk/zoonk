/* oxlint-disable no-console -- A CLI that reports what it captured. */
/**
 * Captures the public pages' pictures of real product screens from Main's demo routes, in every
 * language and theme: the whole screen, a near-square detail for cards, and each plate's capture
 * at the plate's own size (`PLATES`), content only (the page draws the frame, the ring and the
 * stage). It also lifts the example mind maps' paper to true white. Run it against a production
 * server started with `ZOONK_NO_AI_SPEND=1 pnpm start main`; the demo routes call no model.
 *
 * pnpm --filter main marketing:stills --base <Main's URL> [--screen <id>] [--locale <code>]
 */
import { execFileSync } from "node:child_process";
import { readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { type Browser, type Page, chromium } from "@playwright/test";
import sharp from "sharp";
import { z } from "zod";
import { FEATURE_CARD_SCREENS } from "../../apps/main/src/lib/public/feature-card-screens.ts";
import { getPlateCrop } from "../../apps/main/src/lib/public/plate-stills.ts";
import { SUPPORTED_LOCALES } from "../../packages/utils/src/locale.ts";
import { capturePlate, plateJobs, whitenMindMaps } from "./capture-plates.mts";
import {
  MAIN,
  MAX_HEIGHT,
  type Theme,
  measureContentHeight,
  openScreen,
  save,
} from "./still-capture.mts";
import { DETAIL_PIXELS, clearBelow, cropDetail, measureLines } from "./still-crops.mts";

const STILLS = join(MAIN, "public/marketing/stills");

const MANIFEST = join(MAIN, "src/lib/public/examples/stills.json");
const MIND_MAPS = join(MAIN, "src/lib/public/examples/mind-maps/pictures.json");

/** Room kept over a still that starts at its marked top (`data-still-top`), in CSS pixels. */
const TOP_PADDING = 24;

/** No stage shows more of a screen than its top this tall, so a still stops there. */
const STILL_MAX_HEIGHT = 640;
const AT_ONCE = 6;

const stillFileSchema = z.object({ height: z.number(), src: z.string(), width: z.number() });
/** A plate's capture is named by its size (`w470`, `w470h328`), beside the hero and the detail. */
const cropsSchema = z
  .object({ detail: stillFileSchema.optional(), hero: stillFileSchema })
  .catchall(stillFileSchema.optional());

/** Only a screen a feature's card shows gets the card's square. */
const CARD_SCREENS: ReadonlySet<string> = new Set(Object.values(FEATURE_CARD_SCREENS));
const shotsSchema = z.object({ dark: cropsSchema, light: cropsSchema });
const manifestSchema = z.record(z.string(), z.record(z.string(), shotsSchema));
const routesSchema = z.object({ routes: z.record(z.string(), z.unknown()) });

const picturesSchema = z.record(
  z.string(),
  z.record(
    z.string(),
    z.object({ height: z.number(), url: z.string(), width: z.number() }).nullable(),
  ),
);

type Shots = z.infer<typeof shotsSchema>;
type Manifest = z.infer<typeof manifestSchema>;

const { values } = parseArgs({
  options: {
    base: { type: "string" },
    locale: { multiple: true, type: "string" },
    screen: { multiple: true, type: "string" },
  },
});

/** The demo routes the build prerendered, so the list is the app's own registry. */
async function readScreens(): Promise<string[]> {
  const manifest = routesSchema.parse(
    JSON.parse(await readFile(join(MAIN, ".next/prerender-manifest.json"), "utf8")),
  );

  const routes = Object.keys(manifest.routes);

  const screens = routes.flatMap(
    (route) => /^\/en\/demo\/(?<screen>[\w-]+)$/u.exec(route)?.groups?.screen ?? [],
  );

  return [...new Set(screens)].toSorted();
}

/** A gap this tall under a result's last line ends it: what follows is the bottom bar, not the result. */
const RESULT_GAP = 96;

/**
 * Where a still that starts at its result ends: the last line before the first wide gap, so the
 * result keeps as much room under it as over it and the bottom bar stays out.
 */
function resultEnd(lines: readonly { bottom: number; top: number }[]): number {
  const sorted = lines.toSorted((first, second) => first.top - second.top);
  let end = sorted[0]?.bottom ?? 0;

  for (const line of sorted) {
    if (line.top - end > RESULT_GAP) {
      break;
    }

    end = Math.max(end, line.bottom);
  }

  return end;
}

/**
 * Where a screen whose result sits low, such as a finished lesson, starts its still: the top of
 * the highest thing its `data-still-top` selector names, from the content's top. Null when unmarked.
 */
function measureStart(page: Page): Promise<number | null> {
  return page.evaluate(() => {
    const root = document.querySelector("[data-slot=demo-content]")?.getBoundingClientRect();
    const marker = document.querySelector("[data-still-top]");
    const selector = marker instanceof HTMLElement ? marker.dataset.stillTop : null;
    const nodes = selector && marker ? [...marker.querySelectorAll(selector)] : [];
    // Drawn things only: an SVG's `defs` and gradients have empty boxes at the page's top.
    const tops = nodes
      .map((node) => node.getBoundingClientRect())
      .filter((rect) => rect.height > 0)
      .map((rect) => rect.top);

    return tops.length > 0 ? Math.min(...tops) - (root?.top ?? 0) : null;
  });
}

async function captureOne({
  base,
  browser,
  locale,
  screen,
  theme,
}: {
  base: string;
  browser: Browser;
  locale: string;
  screen: string;
  theme: Theme;
}) {
  const { context, page } = await openScreen({ base, browser, locale, screen, theme });

  const content = page.locator("[data-slot=demo-content]");
  const box = await content.boundingBox();

  if (!box) {
    throw new Error(`${locale}/${screen} has no demo content`);
  }

  const contentHeight = await measureContentHeight(page);

  /** The card's detail, from the content's top left. */
  const measured = await page.evaluate(() => {
    const root = document.querySelector("[data-slot=demo-content]")?.getBoundingClientRect();
    const marker = document.querySelector("[data-still-detail]");
    const inner = marker instanceof HTMLElement ? marker.dataset.stillDetail : null;
    const detail = (inner ? marker?.querySelector(inner) : marker)?.getBoundingClientRect();

    const top = root?.top ?? 0;
    const left = root?.left ?? 0;

    return {
      detail: detail
        ? {
            height: detail.height,
            left: detail.left - left,
            top: detail.top - top,
            width: detail.width,
          }
        : null,
    };
  });

  const marked = await measureStart(page);
  const start = marked === null ? 0 : Math.max(0, Math.round(marked - TOP_PADDING));

  const measuredLines = await measureLines(page);

  const lines = measuredLines
    .map((line) => ({ bottom: line.bottom - start, top: line.top - start }))
    .filter((line) => line.top >= 0);

  const edge = Math.min(
    (contentHeight ?? box.height) - start,
    box.height - start,
    MAX_HEIGHT - box.y - start,
    STILL_MAX_HEIGHT,
  );

  const lastLine = resultEnd(lines.filter((line) => line.bottom < edge));

  const height = clearBelow({
    edge: marked === null ? edge : Math.min(edge, Math.ceil(lastLine + TOP_PADDING)),
    lines,
  });

  const detailBox = measured.detail && { ...measured.detail, top: measured.detail.top - start };

  const image = await page.screenshot({
    clip: { height, width: box.width, x: box.x, y: box.y + start },
  });

  await context.close();

  const name = `${screen}/${locale}-${theme}`;

  const hero = await save({ image, name: `${name}-hero` });

  if (!CARD_SCREENS.has(screen)) {
    return { hero };
  }

  const detail = await save({
    image: await cropDetail({ detail: detailBox, image, lines }),
    name: `${name}-detail`,
  });

  return { detail, hero };
}

/**
 * A mind map's card shows its whole sheet, fitted on white (the sheet's own color in both themes),
 * so no word is cut at the card's edge.
 */
async function mindMapDetails(manifest: Manifest) {
  const pictures = picturesSchema.parse(JSON.parse(await readFile(MIND_MAPS, "utf8")));

  for (const locale of SUPPORTED_LOCALES) {
    const picture = pictures[locale]?.percent;

    if (picture) {
      // oxlint-disable-next-line no-await-in-loop -- Ten small crops, one after another.
      const source = await readFile(join(MAIN, "public", picture.url));
      // oxlint-disable-next-line no-await-in-loop -- As above.
      const crop = await sharp(source)
        .flatten({ background: "#ffffff" })
        .resize(DETAIL_PIXELS, DETAIL_PIXELS, { background: "#ffffff", fit: "contain" })
        .toBuffer();

      // oxlint-disable-next-line no-await-in-loop -- As above.
      const detail = await save({ image: crop, name: `mind-map/${locale}-detail` });
      const hero = { height: picture.height, src: picture.url, width: picture.width };

      manifest["mind-map"] = {
        ...manifest["mind-map"],
        [locale]: { dark: { detail, hero }, light: { detail, hero } },
      };
    }
  }
}

/**
 * Plate captures of the screens just taken that no plate asks for any more (a plate removed, or
 * its width or cut changed), out of the manifest and the folder.
 */
async function dropUnusedPlates(manifest: Manifest, screens: ReadonlySet<string>) {
  const wanted = new Set(plateJobs(null).map((job) => `${job.screen} ${getPlateCrop(job.size)}`));

  const unused = Object.entries(manifest)
    .filter(([screen]) => screens.has(screen))
    .flatMap(([screen, locales]) =>
      Object.values(locales).flatMap((shots) =>
        [shots.light, shots.dark].flatMap((crops) =>
          Object.keys(crops)
            .filter((crop) => /^w\d/u.test(crop) && !wanted.has(`${screen} ${crop}`))
            .map((crop) => ({ crop, crops })),
        ),
      ),
    );

  const files = unused.flatMap(({ crop, crops }) => {
    const file = crops[crop];
    Reflect.deleteProperty(crops, crop);
    return file ? [join(MAIN, "public", file.src)] : [];
  });

  await Promise.all(files.map((file) => rm(file, { force: true })));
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

  const screens = values.screen ?? (await readScreens());
  const locales = values.locale ?? [...SUPPORTED_LOCALES];
  const everything = !values.screen && !values.locale;

  if (everything) {
    await rm(STILLS, { force: true, recursive: true });
  }

  const manifest: Manifest = everything
    ? {}
    : manifestSchema.parse(JSON.parse(await readFile(MANIFEST, "utf8").catch(() => "{}")));

  const browser = await chromium.launch();
  const jobs = screens.flatMap((screen) => locales.map((locale) => ({ locale, screen })));

  const capture = async ({ locale, screen }: { locale: string; screen: string }) => {
    const options = { base: values.base ?? "", browser, locale, screen };

    const [light, dark] = await Promise.all([
      captureOne({ ...options, theme: "light" }),
      captureOne({ ...options, theme: "dark" }),
    ]);

    const shots: Shots = { dark, light };
    manifest[screen] = { ...manifest[screen], [locale]: shots };
    console.log(`${screen} ${locale}`);
  };

  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        // oxlint-disable-next-line no-await-in-loop -- A fixed number of browser pages at once.
        await capture(job);
      }
    }),
  );

  const plates = plateJobs(values.screen ? new Set(values.screen) : null).flatMap((job) =>
    locales.map((locale) => ({ ...job, locale })),
  );

  const capturePlates = async (job: (typeof plates)[number]) => {
    const options = { ...job, base: values.base ?? "", browser };

    const [light, dark] = await Promise.all([
      capturePlate({ ...options, theme: "light" }),
      capturePlate({ ...options, theme: "dark" }),
    ]);

    const crop = getPlateCrop(job.size);
    const shots = manifest[job.screen]?.[job.locale];

    if (!shots) {
      throw new Error(`${job.locale}/${job.screen} has a plate but no hero capture`);
    }

    shots.light[crop] = light;
    shots.dark[crop] = dark;
    console.log(`${job.screen} ${job.locale} ${crop}`);
  };

  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let job = plates.shift(); job; job = plates.shift()) {
        // oxlint-disable-next-line no-await-in-loop -- A fixed number of browser pages at once.
        await capturePlates(job);
      }
    }),
  );

  await browser.close();
  await dropUnusedPlates(manifest, new Set(screens));
  await whitenMindMaps();
  await mindMapDetails(manifest);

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
