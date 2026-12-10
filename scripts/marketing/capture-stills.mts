/* oxlint-disable no-console -- A CLI that reports what it captured. */
/**
 * Captures the public pages' pictures of real product screens from Main's demo routes, in every
 * language and theme: the whole screen and a near-square detail for cards, content only (the page
 * draws the frame and the stage). Run it against a production server started with
 * `ZOONK_NO_AI_SPEND=1 pnpm start main`; the demo routes call no model.
 *
 * pnpm --filter main marketing:stills -- --base <Main's URL> [--screen <id>] [--locale <code>]
 */
import { execFileSync } from "node:child_process";
import { mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { type Browser, chromium } from "@playwright/test";
import sharp from "sharp";
import { z } from "zod";
import { SUPPORTED_LOCALES } from "../../packages/utils/src/locale.ts";

const MAIN = resolve(import.meta.dirname, "../../apps/main");
const STILLS = join(MAIN, "public/marketing/stills");
const MANIFEST = join(MAIN, "src/lib/public/examples/stills.json");
const MIND_MAPS = join(MAIN, "src/lib/public/examples/mind-maps/pictures.json");

/** A phone's width, at three device pixels each: the most a still is ever shown at. */
const WIDTH = 390;
const SCALE = 3;
const MAX_HEIGHT = 844;
const QUALITY = 75;
const THEMES = ["light", "dark"] as const;
const AT_ONCE = 6;

/** Time for a late font or picture after the network goes quiet. */
const SETTLE_MS = 300;

/** Where a card's square starts on a screen that marks no detail: under a bar's height. */
const DEFAULT_DETAIL_TOP = 56;

/** How much of a mind map's side its card shows, from the middle. */
const MIND_MAP_DETAIL_SHARE = 0.6;

const WHITE = 255;

type Theme = (typeof THEMES)[number];

const stillFileSchema = z.object({ height: z.number(), src: z.string(), width: z.number() });
const cropsSchema = z.object({ detail: stillFileSchema, hero: stillFileSchema });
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

async function save({ image, name }: { image: Buffer; name: string }): Promise<StillFile> {
  const webp = await sharp(image).webp({ quality: QUALITY }).toBuffer();
  const { height, width } = await sharp(webp).metadata();
  const path = join(STILLS, name);

  await mkdir(join(path, ".."), { recursive: true });
  await writeFile(path, webp);
  return { height, src: `/marketing/stills/${name}`, width };
}

/**
 * The square a card shows: from the screen's marked detail, or a little under its top. A screen
 * shorter than that square goes on in its own background, so a card never stretches it.
 */
async function cropDetail({ detailTop, image }: { detailTop: number; image: Buffer }) {
  const { height, width } = await sharp(image).metadata();
  const top = Math.min(Math.round(detailTop * SCALE), Math.max(0, height - width));
  const kept = Math.min(width, height - top);

  const { data } = await sharp(image)
    .extract({ height: 1, left: 0, top: height - 1, width: 1 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const [red = WHITE, green = WHITE, blue = WHITE] = data;

  return sharp(image)
    .extract({ height: kept, left: 0, top, width })
    .extend({ background: `rgb(${red}, ${green}, ${blue})`, bottom: width - kept })
    .toBuffer();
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
  const context = await browser.newContext({
    colorScheme: theme,
    deviceScaleFactor: SCALE,
    reducedMotion: "reduce",
    viewport: { height: MAX_HEIGHT, width: WIDTH },
  });

  const page = await context.newPage();
  await page.goto(`${base}/${locale}/demo/${screen}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(SETTLE_MS);

  const content = page.locator("[data-slot=demo-content]");
  const box = await content.boundingBox();

  if (!box) {
    throw new Error(`${locale}/${screen} has no demo content`);
  }

  /** Where the card's square starts, and where the screen's own content ends. */
  const measured = await page.evaluate(() => {
    const root = document.querySelector("[data-slot=demo-content]");
    const top = root?.getBoundingClientRect().top ?? 0;
    const detail = document.querySelector("[data-still-detail]")?.getBoundingClientRect();
    const screenBox = root?.firstElementChild?.getBoundingClientRect();

    return {
      contentHeight: screenBox ? screenBox.bottom - top : null,
      detailTop: detail ? detail.top - top : null,
    };
  });

  const detailTop = measured.detailTop ?? DEFAULT_DETAIL_TOP;

  const image = await page.screenshot({
    clip: {
      height: Math.min(measured.contentHeight ?? box.height, box.height, MAX_HEIGHT - box.y),
      width: box.width,
      x: box.x,
      y: box.y,
    },
  });

  await context.close();

  const name = `${screen}/${locale}-${theme}`;

  return {
    detail: await save({
      image: await cropDetail({ detailTop, image }),
      name: `${name}-detail.webp`,
    }),
    hero: await save({ image, name: `${name}-hero.webp` }),
  };
}

/** A mind map's card shows the middle of its sheet, which is white in both themes. */
async function mindMapDetails(manifest: Manifest) {
  const pictures = picturesSchema.parse(JSON.parse(await readFile(MIND_MAPS, "utf8")));

  for (const locale of SUPPORTED_LOCALES) {
    const picture = pictures[locale]?.percent;

    if (picture) {
      // oxlint-disable-next-line no-await-in-loop -- Ten small crops, one after another.
      const source = await readFile(join(MAIN, "public", picture.url));
      const side = Math.round(picture.width * MIND_MAP_DETAIL_SHARE);
      const offset = Math.round((picture.width - side) / 2);
      // oxlint-disable-next-line no-await-in-loop -- As above.
      const crop = await sharp(source)
        .extract({ height: side, left: offset, top: offset, width: side })
        .toBuffer();

      // oxlint-disable-next-line no-await-in-loop -- As above.
      const detail = await save({ image: crop, name: `mind-map/${locale}-detail.webp` });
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
