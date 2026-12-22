/* oxlint-disable no-await-in-loop -- Each worker works one live screen at a time. */
/**
 * Captures the whole phone screens this film lays on the table, in both languages, and measures the
 * circle each one opens on. With the studio running:
 *
 *   node film/films/full-circle/screens.mts <base url> <assets folder>
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { type Browser, type Page, chromium } from "@playwright/test";
import { type Lang, openPhone } from "../../../social/pieces.mts";
import { pick } from "../../../store/capture-demos.mts";

const WORKERS = 4;
const HEIGHT = 780;
const WIDTH = 360;
const SETTLE_MS = 500;
const VERDICT_MS = 1200;
/** A close-up reaches this many radii each way from the circle, with this many pixels in each one. */
const REACH = 2.5;
const RADIUS_PIXELS = 820;

const GOAL = { en: "speak Spanish", pt: "passar no Enem" } as const;
/** The goal is captured half typed too, in this many steps. */
const KEYSTROKES = 4;
const TYPED = Array.from({ length: KEYSTROKES + 1 }, (_, step) => step / KEYSTROKES);
const PLAN = { en: "languagePlan", pt: "pt-BR" } as const;
const CALL = { en: "store#call.en-US", pt: "store#call" } as const;

type Circle = { radius: number; x: number; y: number };

type Screen = {
  act?: (page: Page, lang: Lang) => Promise<void>;
  /** The app's own circle, by its `data-slot`. */
  circle?: string;
  name: string;
  /** How much of the slot the circle fills, when it's drawn inside a picture. */
  share?: number;
  view: (lang: Lang) => string;
};

const percent = (name: string, act?: Screen["act"]): Screen => ({
  act,
  circle: "[data-slot=answer-option-mark]",
  name,
  view: () => "exam-question",
});

const screens: Screen[] = [
  ...TYPED.map((share, index) => ({
    act: async (page: Page, lang: Lang) => {
      const goal = GOAL[lang];
      const field = page.locator("[data-slot=goal-field] textarea").first();
      await field.fill(goal.slice(0, Math.round(goal.length * share)));
    },
    name: `goal-${index}`,
    view: (lang: Lang) => `store#goal.${PLAN[lang]}`,
  })),
  {
    circle: "[data-slot=stops-line-next]",
    name: "plan",
    view: (lang) => `store#ready.${PLAN[lang]}`,
  },
  { circle: "[data-slot=lesson-picture]", name: "earth", share: 0.8304, view: () => "store#earth" },
  { circle: "[data-slot=note-mark]", name: "chord", view: () => "store#lesson" },
  { circle: "[data-slot=call-turn]", name: "call", view: (lang) => CALL[lang] },
  percent("exam-0"),
  percent("exam-1", (page) => pick(page, "25%")),
  percent("exam-2", async (page) => {
    await pick(page, "25%");
    await page.locator("[data-slot=question-main-action]:visible").first().click();
    await page.waitForTimeout(VERDICT_MS);
  }),
];

const [base, folder] = process.argv.slice(2);

if (!base || !folder) {
  throw new Error("Usage: node film/films/full-circle/screens.mts <base url> <assets folder>");
}

const studio: string = base;
const out = resolve(folder);
const circles: Record<string, Circle & { close: { width: number; x: number; y: number } }> = {};

/** The roundest thing in the slot: the slot itself, or a mark inside it. */
async function measure(page: Page, selector: string, share = 1): Promise<Circle> {
  const box = await page
    .locator(selector)
    .filter({ visible: true })
    .first()
    .evaluate((slot) => {
      const nodes = [slot, ...slot.querySelectorAll("*")];

      const square = nodes.find((node) => {
        const { height, width } = node.getBoundingClientRect();
        return width > 0 && Math.abs(width - height) < 1;
      });

      const { height, width, x, y } = (square ?? slot).getBoundingClientRect();
      return { height, width, x, y };
    });

  return { radius: (box.height / 2) * share, x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * The circle drawn again large, since a shot opens with it filling the frame. Stops at the screen's
 * edge: Chromium draws the page at the wrong scale when a crop reaches past it.
 */
async function closeUp(page: Page, { radius, x, y }: Circle, path: string) {
  const client = await page.context().newCDPSession(page);
  const reach = radius * REACH;
  const left = Math.max(0, x - reach);
  const top = Math.max(0, y - reach);
  const width = Math.min(WIDTH, x + reach) - left;
  const height = Math.min(HEIGHT, y + reach) - top;

  const { data } = await client.send("Page.captureScreenshot", {
    captureBeyondViewport: false,
    clip: { height, scale: RADIUS_PIXELS / radius, width, x: left, y: top },
    format: "png",
  });

  await writeFile(path, Buffer.from(data, "base64"));
  return { width, x: left, y: top };
}

async function capture(browser: Browser, lang: Lang, screen: Screen) {
  const { page, screenshot } = await openPhone({
    base: studio,
    browser,
    height: HEIGHT,
    lang,
    view: screen.view(lang),
  });

  try {
    await screen.act?.(page, lang);

    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    });

    await page.waitForTimeout(SETTLE_MS);

    if (screen.circle) {
      const circle = await measure(page, screen.circle, screen.share);

      await page.addStyleTag({
        content: "[data-slot=call-turn] > :not(:first-child) { opacity: 0 }",
      });

      const close = await closeUp(page, circle, join(out, lang, `${screen.name}-close.png`));
      circles[`${lang}/${screen.name}`] = { ...circle, close };
    }

    await screenshot({ path: join(out, lang, `${screen.name}.png`) });
  } catch (error) {
    throw new Error(`${lang}/${screen.name}`, { cause: error });
  } finally {
    await page.close();
  }
}

const langs = ["en", "pt"] as const;
const jobs = langs.flatMap((lang) => screens.map((screen) => ({ lang, screen })));
await Promise.all(langs.map((lang) => mkdir(join(out, lang), { recursive: true })));
const browser = await chromium.launch();

try {
  await Promise.all(
    Array.from({ length: WORKERS }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        await capture(browser, job.lang, job.screen);
      }
    }),
  );
} finally {
  await browser.close();
}

const sorted = Object.fromEntries(
  Object.entries(circles).toSorted(([one], [other]) => one.localeCompare(other)),
);

await writeFile(join(import.meta.dirname, "circles.json"), `${JSON.stringify(sorted, null, 2)}\n`);
