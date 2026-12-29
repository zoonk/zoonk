/* oxlint-disable no-console -- A CLI that reports what it captured. */
/**
 * Captures the companies' site's pictures from the studio: every screen in its `pieces.ts` once per
 * language and theme, its share card in every language, and the characters it borrows from the web
 * app. Run it against `pnpm --filter studio studio`; the demo routes call no model.
 *
 * pnpm --filter studio marketing:brand-stills --base <studio URL> [--piece <name>] [--locale <code>]
 */
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { type Browser, chromium } from "@playwright/test";
import sharp from "sharp";
import { z } from "zod";
import { CAST, ENDS_WITH_ITS_WORDS, PIECES } from "../../apps/brands/src/lib/pieces.ts";
import { SUPPORTED_LOCALES } from "../../packages/utils/src/locale.ts";
import { type Theme, openScreen, runJobs, save, sorted } from "./still-capture.mts";
import { measureLines } from "./still-crops.mts";

const ROOT = resolve(import.meta.dirname, "../../apps/brands");
const MAIN_CAST = resolve(import.meta.dirname, "../../apps/main/public/marketing/cast");
const MANIFEST = join(ROOT, "src/lib/pieces.json");
const AT_ONCE = 6;
const SCREEN = { height: 780, width: 360 };
const MARGIN = 20;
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
  await context.close();
  return image;
}

async function main() {
  const { base } = values;

  if (!base) {
    throw new Error("Pass --base with the running studio URL.");
  }

  const locales = values.locale ?? [...SUPPORTED_LOCALES];
  const wanted = (name: string) => !values.piece || values.piece.includes(name);
  const manifest = manifestSchema.parse(JSON.parse(await readFile(MANIFEST, "utf8")));
  const browser = await chromium.launch();

  const screens = Object.entries(PIECES)
    .filter(([name]) => wanted(name))
    .flatMap(([name, screen]) =>
      locales.map((locale) => async () => {
        const shoot = async (theme: Theme) => {
          const image = await capture({
            base,
            browser,
            isWhole: !ENDS_WITH_ITS_WORDS.has(name),
            locale,
            scale: 3,
            screen,
            size: SCREEN,
            theme,
          });

          return save({ image, name: `${name}/${locale}-${theme}`, root: ROOT });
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
          screen: "brand-share-card",
          size: SHARE_CARD,
          theme: "light",
        });

        const src = `/marketing/share-card/${locale}.jpg`;
        const file = join(ROOT, "public", src);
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

  const cast = join(ROOT, "public/marketing/cast");
  await mkdir(cast, { recursive: true });

  await Promise.all(
    CAST.map((name) => copyFile(join(MAIN_CAST, `${name}.svg`), join(cast, `${name}.svg`))),
  );

  await writeFile(
    MANIFEST,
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

  execFileSync("pnpm", ["exec", "oxfmt", MANIFEST], { stdio: "inherit" });
}

await main();
