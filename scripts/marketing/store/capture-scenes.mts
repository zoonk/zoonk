/* oxlint-disable no-magic-numbers -- Store canvas dimensions, crop coordinates and gesture timings. */
/* oxlint-disable no-await-in-loop -- Each page runs one capture or interaction at a time. */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { DARK_PIECE_SURFACE, type Theme, loadCapture } from "../still-capture.mts";
import { type StoreMarket } from "../studio/src/store/store-frames.ts";
import { MARKET_SAMPLES } from "../studio/src/store/store-markets.ts";
import { SCALE, captureLayouts, closeGap, spreadOnly } from "./capture-layouts.mts";

/** How tall a practice's screen is where its drawing ends just above its bar. */
export const LESSON_HEIGHT = 600;
export const EARTH_HEIGHT = 620;
/** A phone tall enough to draw the diagram large, which leaves empty rows over the answers. */
const EARTH_PAGE_HEIGHT = 810;
export const SQL_HEIGHT = 780;

const samples = [
  ["goal.plan", 692],
  ["ready.plan", 692],
  ["lesson", LESSON_HEIGHT],
  ["tutor", 692],
  ["call", 620],
  ["earth", EARTH_PAGE_HEIGHT],
  ["goal.earth", 692],
  ["goal.languagePlan", 692],
  ["ready.languagePlan", 692],
  ["mock", 670],
  ["result", 530],
] as const;

const PAGE_WIDTH = 360;

function marketScenes(id: StoreMarket): [string, number][] {
  return [
    [`goal.${id}`, 692],
    [`ready.${id}`, 692],
    [`exam.${id}`, 961],
    [`retry.${id}`, 961],
    [`work.${id}`, MARKET_SAMPLES[id].practice ? 790 : SQL_HEIGHT],
  ];
}

export async function settle(page: Page) {
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });

  await page.evaluate(async () => {
    await document.fonts.ready;

    await Promise.all(
      [...document.images]
        .filter((image) => image.src && image.loading !== "lazy")
        .map((image) => image.decode()),
    );
  });

  await page.waitForTimeout(700);
}
async function interact(page: Page, name: string) {
  if (name === "duelWide") {
    await page.getByRole("radio").first().click();
  }

  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });

  await page.mouse.move(0, 0);
  await page.waitForTimeout(350);
}

async function crop(page: Page, name: string, height: number) {
  if (name.startsWith("goal.")) {
    const box = await page.locator("[data-slot=goal-field]").boundingBox();

    if (!box) {
      throw new Error("Missing goal");
    }

    return { height: Math.ceil(box.height) + 2, width: 330, x: 15, y: Math.floor(box.y) - 1 };
  }

  const area = { height, width: PAGE_WIDTH, x: 0, y: 0 };

  if (name.startsWith("ready.")) {
    const end = await page.locator("[data-slot=first-set]").boundingBox();

    if (!end) {
      throw new Error("Missing plan");
    }

    return { ...area, height: Math.ceil(end.y + end.height) + 16 };
  }

  if (name === "tutor") {
    const box = await page.locator("[data-slot=message]").first().boundingBox();
    const end = await page.locator("[data-slot=input-group]").first().boundingBox();

    if (!box || !end) {
      throw new Error("Missing tutor");
    }

    const y = Math.floor(box.y) - 20;
    return { ...area, height: Math.ceil(end.y + end.height) - y + 16, y };
  }

  return area;
}

export async function saveCaptions(page: Page, out: string) {
  const entries = await page
    .locator("[data-caption]")
    .evaluateAll((nodes) =>
      nodes.map((node) => [
        node.dataset.caption,
        [node.firstChild?.textContent?.trim(), node.querySelector("em")?.textContent],
      ]),
    );

  await writeFile(join(out, "captions.json"), JSON.stringify(Object.fromEntries(entries)));
}

/** One part of a scene on its own, by the app's own `data-slot`, with some room around it. */
async function savePart(
  page: Page,
  { image, path, room, slot }: { image: Buffer; path: string; room: number; slot: string },
) {
  const box = await page.locator(`[data-slot=${slot}]:visible`).first().boundingBox();

  if (!box) {
    throw new Error(`Missing ${slot}`);
  }

  await sharp(image)
    .extract({
      height: Math.round((box.height + 2 * room) * SCALE),
      left: Math.round((box.x - room) * SCALE),
      top: Math.round((box.y - room) * SCALE),
      width: Math.round((box.width + 2 * room) * SCALE),
    })
    .toFile(path);
}

/** The diagram without the empty rows over its answers: all of them, or as many as a store's frame doesn't fill. */
async function saveEarth(
  page: Page,
  image: Buffer,
  { out, tight }: { out: string; tight: boolean },
) {
  const drawing = await page.locator("[data-slot=interactive-step-layout]").boundingBox();
  const bar = await page.locator("[data-slot=bottom-bar]").boundingBox();

  if (!drawing || !bar) {
    throw new Error("Missing diagram answers");
  }

  const foot = Math.floor(bar.y);
  const empty = foot - Math.ceil(drawing.y + drawing.height);
  const height = tight ? empty : EARTH_PAGE_HEIGHT - EARTH_HEIGHT;
  await writeFile(join(out, "earth.png"), await closeGap(image, { height, y: foot - height }));
}

export async function captureScenes({
  base,
  browser,
  locale,
  out,
  markets,
  only,
  layouts = false,
  theme = "light",
  tight = false,
}: {
  base: string;
  browser: Browser;
  locale: string;
  out: string;
  markets: StoreMarket[];
  only?: string[];
  layouts?: boolean;
  theme?: Theme;
  /** Ends the diagram's drawing right over its answers, for a page that crops it short. */
  tight?: boolean;
}) {
  await mkdir(out, { recursive: true });

  const page = await browser.newPage({
    colorScheme: theme,
    deviceScaleFactor: SCALE,
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
  });

  try {
    const us: [string, number][] = markets.includes("en-US")
      ? [
          ["intro.en-US", 492],
          ["call.en-US", 620],
        ]
      : [];

    const wide: [string, number][] = layouts
      ? [
          ["balance", 900],
          ["timed", 680],
          ["duelWide", 680],
          ...markets.map((id): [string, number] => [`query.${id}`, 680]),
        ]
      : [];

    const targets = [...samples, ...wide, ...markets.flatMap((id) => marketScenes(id)), ...us];

    for (const [name, height] of targets.filter(([key]) => !only || only.includes(key))) {
      await page.setViewportSize({ height, width: PAGE_WIDTH });

      const screenshot = await loadCapture(
        page,
        `${base}/${locale}/demo/store?take=${name}#${name}`,
      );

      await page.locator("[data-store-scene] > *").first().waitFor({ state: "visible" });
      await settle(page);

      if (theme === "dark") {
        await page.addStyleTag({ content: DARK_PIECE_SURFACE });
      }

      if (name === "lesson") {
        await page.waitForTimeout(950);
      }

      await interact(page, name);

      if (name === "goal.plan") {
        await saveCaptions(page, out);
      }

      if (!spreadOnly(name)) {
        const image = await screenshot({
          clip: await crop(page, name, height),
          path: join(out, `${name}.png`),
        });

        if (name === "earth") {
          await savePart(page, {
            image,
            path: join(out, "layers.png"),
            room: 10,
            slot: "guide-choices",
          });

          await saveEarth(page, image, { out, tight });
        }

        if (name === "lesson" && locale === "en") {
          await mkdir(join(out, "..", "art"), { recursive: true });

          await savePart(page, {
            image,
            path: join(out, "..", "art", "keys.png"),
            room: 0,
            slot: "piano-keyboard",
          });
        }
      }

      if (layouts && name !== "goal.earth") {
        await captureLayouts(page, out, name);
      }
    }
  } finally {
    await page.close();
  }
}
