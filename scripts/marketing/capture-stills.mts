/* oxlint-disable no-console -- A CLI that reports what it captured. */
/**
 * Captures the public pages' pictures of real product screens from Main's demo routes, in every
 * language and theme: the whole screen and a near-square detail for cards, content only (the page
 * draws the frame and the stage). Run it against a production server started with
 * `ZOONK_NO_AI_SPEND=1 pnpm start main`; the demo routes call no model.
 *
 * pnpm --filter main marketing:stills --base <Main's URL> [--screen <id>] [--locale <code>]
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { type Browser, type Page, chromium } from "@playwright/test";
import sharp from "sharp";
import { z } from "zod";
import { FEATURE_CARD_SCREENS } from "../../apps/main/src/lib/public/feature-card-screens.ts";
import { SUPPORTED_LOCALES } from "../../packages/utils/src/locale.ts";
import { DETAIL_PIXELS, SCALE, clearBelow, cropDetail, measureLines } from "./still-crops.mts";

const MAIN = resolve(import.meta.dirname, "../../apps/main");
const STILLS = join(MAIN, "public/marketing/stills");
const MANIFEST = join(MAIN, "src/lib/public/examples/stills.json");
const MIND_MAPS = join(MAIN, "src/lib/public/examples/mind-maps/pictures.json");

/** A phone's width, at two device pixels each (`SCALE`): sharp on a laptop's and most phones' screens, at a size a page can carry. */
const WIDTH = 390;

/** Room kept over a still that starts at its marked top (`data-still-top`), in CSS pixels. */
const TOP_PADDING = 24;
const MAX_HEIGHT = 844;

/** No stage shows more of a screen than its top this tall, so a still stops there. */
const STILL_MAX_HEIGHT = 640;
const QUALITY = 75;
const THEMES = ["light", "dark"] as const;
const AT_ONCE = 6;

/** Time for a late font or picture after the network goes quiet. */
const SETTLE_MS = 800;

type Theme = (typeof THEMES)[number];

const stillFileSchema = z.object({ height: z.number(), src: z.string(), width: z.number() });
const cropsSchema = z.object({ detail: stillFileSchema.optional(), hero: stillFileSchema });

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

type StillFile = z.infer<typeof stillFileSchema>;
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

/** How much of a still's content hash its file name carries. */
const HASH_LENGTH = 8;

/**
 * Saves a still under a name that carries its content's hash, such as `mock-result/en-light-hero-
 * 3f9a1c2e.webp`, so a new capture gets a new address that no image cache has seen. The capture it
 * replaces is deleted.
 */
async function save({ image, name }: { image: Buffer; name: string }): Promise<StillFile> {
  const webp = await sharp(image).webp({ quality: QUALITY }).toBuffer();
  const { height, width } = await sharp(webp).metadata();
  const hash = createHash("sha256").update(webp).digest("hex").slice(0, HASH_LENGTH);
  const file = `${name}-${hash}.webp`;
  const folder = join(STILLS, dirname(name));
  const prefix = `${basename(name)}-`;

  await mkdir(folder, { recursive: true });
  const earlier = await readdir(folder);

  await Promise.all(
    earlier
      .filter((entry) => entry.startsWith(prefix) && entry !== basename(file))
      .map((entry) => rm(join(folder, entry))),
  );

  await writeFile(join(STILLS, file), webp);
  return { height, src: `/marketing/stills/${file}`, width };
}

/**
 * A screen that opens on a step before the one it shows, such as a result's stars before its
 * feedback, says how many times to press Enter, the product's own way to the next step.
 */
async function pressThrough(page: Page) {
  const marker = page.locator("[data-still-enter]").first();
  const marked = (await marker.count()) > 0;
  const presses = marked ? Number(await marker.evaluate((node) => node.dataset.stillEnter)) : 0;

  for (let press = 0; press < presses; press += 1) {
    // oxlint-disable-next-line no-await-in-loop -- Each press waits for the step it opens.
    await page.keyboard.press("Enter");
    // oxlint-disable-next-line no-await-in-loop -- As above.
    await page.waitForTimeout(SETTLE_MS);
  }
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
  // A phone's touch screen: its controls' sizes, and no keycaps, which only a keyboard shows.
  const context = await browser.newContext({
    colorScheme: theme,
    deviceScaleFactor: SCALE,
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
    viewport: { height: MAX_HEIGHT, width: WIDTH },
  });

  const page = await context.newPage();
  await page.goto(`${base}/${locale}/demo/${screen}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(SETTLE_MS);
  await pressThrough(page);

  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });

  const content = page.locator("[data-slot=demo-content]");
  const box = await content.boundingBox();

  if (!box) {
    throw new Error(`${locale}/${screen} has no demo content`);
  }

  /** The card's detail, and where the screen's own content ends, from the content's top left. */
  const measured = await page.evaluate(() => {
    const root = document.querySelector("[data-slot=demo-content]")?.getBoundingClientRect();
    const marker = document.querySelector("[data-still-detail]");
    const inner = marker instanceof HTMLElement ? marker.dataset.stillDetail : null;
    const detail = (inner ? marker?.querySelector(inner) : marker)?.getBoundingClientRect();

    const screenBox = document
      .querySelector("[data-slot=demo-content]")
      ?.firstElementChild?.getBoundingClientRect();

    const top = root?.top ?? 0;
    const left = root?.left ?? 0;

    return {
      // A wrapper drawn as `contents` has no box of its own, so the whole content area counts.
      contentHeight: screenBox && screenBox.height > 0 ? screenBox.bottom - top : null,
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
    (measured.contentHeight ?? box.height) - start,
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

  await browser.close();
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
