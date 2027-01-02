/* oxlint-disable no-console -- A CLI that reports what it captured. */
/**
 * Captures the pictures of the companies' site, the teams' or the schools': every screen in its
 * `pieces.ts` once per language and theme, its share card in every language, and the characters it
 * borrows from the web app. Run it against `pnpm --filter studio studio`; the demo routes call no model.
 *
 * pnpm --filter studio marketing:site-stills --site <brands|schools|teams> --base <studio URL> [--piece <name>] [--locale <code>]
 */
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { type Browser, chromium } from "@playwright/test";
import sharp from "sharp";
import { z } from "zod";
import {
  CAST as BRANDS_CAST,
  PIECES as BRANDS_PIECES,
  ENDS_WITH_ITS_WORDS,
} from "../../apps/brands/src/lib/pieces.ts";
import {
  CAST as SCHOOLS_CAST,
  PIECES as SCHOOLS_PIECES,
} from "../../apps/schools/src/lib/pieces.ts";
import { PIECES as TEAMS_PIECES } from "../../apps/teams/src/lib/pieces.ts";
import { SUPPORTED_LOCALES } from "../../packages/utils/src/locale.ts";
import { type Theme, measureGaps, openScreen, runJobs, save, sorted } from "./still-capture.mts";
import { measureLines } from "./still-crops.mts";

const listCast = (cast: readonly string[]) => cast.map((name) => `cast/${name}.svg`);

const SITES = {
  brands: { art: listCast(BRANDS_CAST), pieces: BRANDS_PIECES, shareCard: "brand-share-card" },
  schools: { art: listCast(SCHOOLS_CAST), pieces: SCHOOLS_PIECES, shareCard: "school-share-card" },
  teams: { art: [], pieces: TEAMS_PIECES, shareCard: "team-share-card" },
};

const MAIN_ART = resolve(import.meta.dirname, "../../apps/main/public/marketing");
const AT_ONCE = 6;
const SCREEN = { height: 780, width: 360 };
const MARGIN = 20;
const SHARE_CARD = { height: 630, width: 1200 };
const SHARE_CARD_QUALITY = 88;
const SHARE_CARD_NAME = "shareCard";

const fileSchema = z.object({ height: z.number(), src: z.string(), width: z.number() });

const shotsSchema = z.object({
  dark: fileSchema,
  gaps: z.array(z.number()).optional(),
  light: fileSchema,
});

const manifestSchema = z.object({
  screens: z.record(z.string(), z.record(z.string(), shotsSchema)),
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

async function capture({
  isWhole = true,
  size,
  ...options
}: {
  base: string;
  browser: Browser;
  /** False for a screen that ends with its last line, however many lines a language takes. */
  isWhole?: boolean;
  locale: string;
  scale: number;
  screen: string;
  size: { height: number; width: number };
  theme: Theme;
}) {
  const { context, page, screenshot } = await openScreen({ ...options, size });
  const lines = isWhole ? [] : await measureLines(page);
  const end = Math.max(...lines.map(({ bottom }) => bottom)) + MARGIN;
  const height = isWhole ? size.height : Math.min(size.height, end);
  const image = await screenshot({ clip: { height, width: size.width, x: 0, y: 0 } });
  const gaps = await measureGaps(page);
  await context.close();
  return { gaps, image };
}

async function main() {
  const { base, site } = values;

  if (!base) {
    throw new Error("Pass --base with the running studio URL.");
  }

  if (site !== "brands" && site !== "schools" && site !== "teams") {
    throw new Error("Pass --site brands, --site schools or --site teams.");
  }

  const { art, pieces, shareCard } = SITES[site];
  const root = resolve(import.meta.dirname, "../../apps", site);
  const manifestFile = join(root, "src/lib/pieces.json");

  const locales = values.locale ?? [...SUPPORTED_LOCALES];
  const wanted = (name: string) => !values.piece || values.piece.includes(name);
  const manifest = manifestSchema.parse(JSON.parse(await readFile(manifestFile, "utf8")));
  // Linux rounds each letter to a whole pixel, which spreads a word's letters apart.
  const browser = await chromium.launch({ args: ["--font-render-hinting=none"] });

  const screens = Object.entries(pieces)
    .filter(([name]) => wanted(name))
    .flatMap(([name, screen]) =>
      locales.map((locale) => async () => {
        const shoot = async (theme: Theme) => {
          const { gaps, image } = await capture({
            base,
            browser,
            isWhole: !ENDS_WITH_ITS_WORDS.has(name),
            locale,
            scale: 3,
            screen,
            size: SCREEN,
            theme,
          });

          const file = await save({ image, name: `${name}/${locale}-${theme}`, root });
          return { file, gaps };
        };

        const [light, dark] = await Promise.all([shoot("light"), shoot("dark")]);

        manifest.screens[name] = {
          ...manifest.screens[name],
          [locale]: { dark: dark.file, gaps: light.gaps, light: light.file },
        };

        console.log(`${name} ${locale}`);
      }),
    );

  const shareCards = wanted(SHARE_CARD_NAME)
    ? locales.map((locale) => async () => {
        const { image } = await capture({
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

  await runJobs({ atOnce: AT_ONCE, jobs, run: (job) => job() });

  await browser.close();

  await Promise.all(
    art.map(async (name) => {
      const file = join(root, "public/marketing", name);
      await mkdir(dirname(file), { recursive: true });
      await copyFile(join(MAIN_ART, name), file);
    }),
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
