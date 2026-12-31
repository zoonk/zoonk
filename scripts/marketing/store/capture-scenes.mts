/* oxlint-disable no-magic-numbers -- Store canvas dimensions, crop coordinates and gesture timings. */
/* oxlint-disable no-await-in-loop -- Each page runs one capture or interaction at a time. */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { z } from "zod";
import { DARK_PIECE_SURFACE, type Theme, blurFocus, loadCapture } from "../still-capture.mts";
import { type StoreMarket } from "../studio/src/store/store-frames.ts";
import { MARKET_SAMPLES } from "../studio/src/store/store-markets.ts";
import { SCALE, captureLayouts, findMoment, spreadOnly } from "./capture-layouts.mts";

const samples = [
  ["goal.plan", 692],
  ["ready.plan", 692],
  ["lesson", 526],
  ["stage.progress", 640],
  ["next.progress", 700],
  ["tutor", 692],
  ["call", 620],
  ["earth", 810],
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
    [`work.${id}`, MARKET_SAMPLES[id].practice ? 790 : 884],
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

export async function nameLayers(page: Page) {
  const layers = await page.locator("[data-store-scene]").getAttribute("data-layers");

  const labels = z
    .array(z.string())
    .length(3)
    .parse(JSON.parse(layers ?? "[]"));

  const card = (name: string) => page.getByRole("button", { exact: true, name });

  for (const [index, label] of labels.entries()) {
    await card(String(index + 1)).click();
    await card(label).click();
  }
}

async function interact(page: Page, name: string) {
  if (name === "duelWide") {
    await page.getByRole("radio").first().click();
  }

  if (name === "earth") {
    await nameLayers(page);
  }

  const sql = page.locator("[data-slot=activity-code-editor] textarea");

  if (name.startsWith("work.") && (await sql.count())) {
    await sql.fill("SELECT id, price\nFROM orders\nWHERE price > 50;");
    await sql.press("Control+Enter");
    await page.locator("[data-slot=activity-canvas] table").nth(1).waitFor({ timeout: 9000 });
  }

  await blurFocus(page);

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

  const moment = await findMoment(page);

  if (moment) {
    return { ...area, ...moment };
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

async function saveCaptions(page: Page, out: string) {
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

async function saveSection(page: Page, image: Buffer, out: string) {
  const box = await page.locator("[data-slot=activity-canvas]").boundingBox();

  if (!box) {
    throw new Error("Missing layer names");
  }

  await sharp(image)
    .extract({
      height: Math.floor(box.height) * SCALE,
      left: Math.ceil(box.x) * SCALE,
      top: Math.ceil(box.y) * SCALE,
      width: Math.floor(box.width) * SCALE,
    })
    .toFile(join(out, "layers.png"));
}
/** The piano alone, cut from the lesson it's in. */
async function saveKeys({
  clip,
  image,
  out,
  page,
}: {
  clip: { x: number; y: number };
  image: Buffer;
  out: string;
  page: Page;
}) {
  const keys = await page.locator("[data-slot=piano-keyboard]").boundingBox();

  if (!keys) {
    throw new Error("No piano");
  }

  await mkdir(join(out, "..", "art"), { recursive: true });

  await sharp(image)
    .extract({
      height: Math.round(keys.height * SCALE),
      left: Math.round((keys.x - clip.x) * SCALE),
      top: Math.round((keys.y - clip.y) * SCALE),
      width: Math.round(keys.width * SCALE),
    })
    .toFile(join(out, "..", "art", "keys.png"));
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
}: {
  base: string;
  browser: Browser;
  locale: string;
  out: string;
  markets: StoreMarket[];
  only?: string[];
  layouts?: boolean;
  theme?: Theme;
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
        const clip = await crop(page, name, height);
        const image = await screenshot({ clip, path: join(out, `${name}.png`) });

        if (name === "earth") {
          await saveSection(page, image, out);
        }

        if (name === "lesson" && locale === "en") {
          await saveKeys({ clip, image, out, page });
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
