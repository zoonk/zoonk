/* oxlint-disable no-console -- A CLI that reports what it captured. */
/**
 * Captures the pictures of the companies' site or the schools': every screen in its `pieces.ts` once
 * per language and theme, its share card in every language, and the characters it borrows from the
 * web app. Run it against `pnpm --filter studio studio`; the demo routes call no model.
 *
 * pnpm --filter studio marketing:site-stills --site <brands|schools> --base <studio URL> [--piece <name>] [--locale <code>]
 */
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { type Browser, chromium } from "@playwright/test";
import sharp from "sharp";
import { z } from "zod";
import { CAST as BRANDS_CAST, PIECES as BRANDS_PIECES } from "../../apps/brands/src/lib/pieces.ts";
import {
  CAST as SCHOOLS_CAST,
  PIECES as SCHOOLS_PIECES,
} from "../../apps/schools/src/lib/pieces.ts";
import { SUPPORTED_LOCALES } from "../../packages/utils/src/locale.ts";
import { type Theme, openScreen, save } from "./still-capture.mts";

const SITES = {
  brands: { cast: BRANDS_CAST, pieces: BRANDS_PIECES, shareCard: "brand-share-card" },
  schools: { cast: SCHOOLS_CAST, pieces: SCHOOLS_PIECES, shareCard: "school-share-card" },
};

const MAIN_CAST = resolve(import.meta.dirname, "../../apps/main/public/marketing/cast");
const AT_ONCE = 6;
const SCREEN = { height: 780, width: 360 };
const SHARE_CARD = { height: 630, width: 1200 };
const SHARE_CARD_QUALITY = 88;
const SHARE_CARD_NAME = "shareCard";

const fileSchema = z.object({ height: z.number(), src: z.string(), width: z.number() });

const manifestSchema = z.object({
  screens: z.record(
    z.string(),
    z.record(z.string(), z.object({ dark: fileSchema, light: fileSchema })),
  ),
  shareCards: z.record(z.string(), z.string()),
});

const { values } = parseArgs({
  options: {
    base: { type: "string" },
    locale: { multiple: true, type: "string" },
    piece: { multiple: true, type: "string" },
    site: { type: "string" },
  },
});

function sorted<Value>(record: Record<string, Value>): Record<string, Value> {
  return Object.fromEntries(Object.entries(record).toSorted(([a], [b]) => a.localeCompare(b)));
}

async function capture({
  size,
  ...options
}: {
  base: string;
  browser: Browser;
  locale: string;
  scale: number;
  screen: string;
  size: { height: number; width: number };
  theme: Theme;
}) {
  const { context, screenshot } = await openScreen({ ...options, size });
  const image = await screenshot();
  await context.close();
  return image;
}

async function main() {
  const { base, site } = values;

  if (!base) {
    throw new Error("Pass --base with the running studio URL.");
  }

  if (site !== "brands" && site !== "schools") {
    throw new Error("Pass --site brands or --site schools.");
  }

  const { cast, pieces, shareCard } = SITES[site];
  const root = resolve(import.meta.dirname, "../../apps", site);
  const manifestFile = join(root, "src/lib/pieces.json");

  const locales = values.locale ?? [...SUPPORTED_LOCALES];
  const wanted = (name: string) => !values.piece || values.piece.includes(name);
  const manifest = manifestSchema.parse(JSON.parse(await readFile(manifestFile, "utf8")));
  const browser = await chromium.launch();

  const screens = Object.entries(pieces)
    .filter(([name]) => wanted(name))
    .flatMap(([name, screen]) =>
      locales.map((locale) => async () => {
        const shoot = async (theme: Theme) => {
          const image = await capture({
            base,
            browser,
            locale,
            scale: 3,
            screen,
            size: SCREEN,
            theme,
          });

          return save({ image, name: `${name}/${locale}-${theme}`, root });
        };

        const [light, dark] = await Promise.all([shoot("light"), shoot("dark")]);
        manifest.screens[name] = { ...manifest.screens[name], [locale]: { dark, light } };
        console.log(`${name} ${locale}`);
      }),
    );

  const shareCards = wanted(SHARE_CARD_NAME)
    ? locales.map((locale) => async () => {
        const image = await capture({
          base,
          browser,
          locale,
          scale: 1,
          screen: shareCard,
          size: SHARE_CARD,
          theme: "light",
        });

        const src = `/marketing/share-card/${locale}.jpg`;
        const file = join(root, "public", src);
        await mkdir(dirname(file), { recursive: true });
        // Apps that preview links don't all read WebP.
        await writeFile(file, await sharp(image).jpeg({ quality: SHARE_CARD_QUALITY }).toBuffer());
        manifest.shareCards[locale] = src;
        console.log(`${SHARE_CARD_NAME} ${locale}`);
      })
    : [];

  const jobs = [...screens, ...shareCards];

  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        // oxlint-disable-next-line no-await-in-loop -- A fixed number of browser pages at once.
        await job();
      }
    }),
  );

  await browser.close();

  const castFolder = join(root, "public/marketing/cast");
  await mkdir(castFolder, { recursive: true });

  await Promise.all(
    cast.map((name) => copyFile(join(MAIN_CAST, `${name}.svg`), join(castFolder, `${name}.svg`))),
  );

  await writeFile(
    manifestFile,
    `${JSON.stringify(
      {
        screens: Object.fromEntries(
          Object.entries(sorted(manifest.screens)).map(([name, shots]) => [name, sorted(shots)]),
        ),
        shareCards: sorted(manifest.shareCards),
      },
      null,
      2,
    )}\n`,
  );

  execFileSync("pnpm", ["exec", "oxfmt", manifestFile], { stdio: "inherit" });
}

await main();
