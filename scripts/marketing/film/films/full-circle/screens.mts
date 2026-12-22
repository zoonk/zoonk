/* oxlint-disable no-await-in-loop -- Each worker works one live screen at a time. */
/**
 * Captures the phone screens this film lays on the table, in both languages, and measures the circle
 * each one opens on. Each is taken on a screen as short as the part each cut shows, so what matters
 * fills it, down to the app's own bottom bar. The goal box is the home page's, typed in and never
 * sent. With the studio running:
 *
 *   node film/films/full-circle/screens.mts <base url> <assets folder>
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { type Browser, type Page, chromium } from "@playwright/test";
import { type Lang, PIECE_SCALE, openPhone } from "../../../social/pieces.mts";
import { pick } from "../../../store/capture-demos.mts";

const WORKERS = 4;
const WIDTH = 360;
const SITE = "https://www.zoonk.com";
const GOAL_SCROLL = { tall: 0, wide: 30 } as const;

/** How much of each screen the film shows, from its top, on the wide and the vertical cut. */
const SHOWN = { tall: 520, wide: 404 } as const;
const GOAL_SHOWN = { tall: 426, wide: 398 } as const;
const EARTH_SHOWN = { tall: 360, wide: 360 } as const;
const CALL_SHOWN = { tall: 520, wide: 520 } as const;
const CHORD_SHOWN = { tall: 430, wide: 430 } as const;
const KEYS_TOP = 132;
const EXAM_SHOWN = { tall: 572, wide: 404 } as const;
const SETTLE_MS = 500;
const VERDICT_MS = 1200;
/** A close-up reaches this many radii each way from the circle, with this many pixels in each one. */
const REACH = 2.5;
const RADIUS_PIXELS = 820;

const LOCALE = { en: "en-US", pt: "pt-BR" } as const;
const GOAL = { en: "speak Spanish", pt: "passar no Enem" } as const;
/** The goal is captured half typed too, in this many steps. */
const KEYSTROKES = 4;
const TYPED = Array.from({ length: KEYSTROKES + 1 }, (_, step) => step / KEYSTROKES);
const PLAN = { en: "languagePlan", pt: "pt-BR" } as const;
const CALL = { en: "store#call.en-US", pt: "store#call" } as const;

type Cut = "tall" | "wide";
type Job = { cut: Cut; lang: Lang; screen: Screen };

type Circle = { radius: number; x: number; y: number };

type Screen = {
  act?: (page: Page, lang: Lang) => Promise<void>;
  /** The app's own circle, by its `data-slot`. */
  circle?: string;
  name: string;
  shown?: Record<Cut, number>;
  /** How much of the slot the circle fills, when it's drawn inside a picture. */
  share?: number;
  view: (lang: Lang) => string;
};

const percent = (name: string, act?: Screen["act"]): Screen => ({
  act,
  circle: "[data-slot=answer-option-mark]",
  name,
  shown: EXAM_SHOWN,
  view: () => "exam-question",
});

/** Scrolls the keys up under the lesson's bar, with room added below so they can go that far. */
async function showKeys(page: Page) {
  await page
    .locator("[data-slot=piano-keyboard]")
    .first()
    .evaluate((keys, top) => {
      let scroller = keys.parentElement;

      while (scroller && !/auto|scroll/u.test(getComputedStyle(scroller).overflowY)) {
        scroller = scroller.parentElement;
      }

      const box = scroller ?? document.scrollingElement;
      const room = document.createElement("div");
      room.style.cssText = "height:400px;flex:none";
      (scroller ?? document.body).append(room);
      box?.scrollBy(0, keys.getBoundingClientRect().top - top);
    }, KEYS_TOP);
}

const screens: Screen[] = [
  {
    circle: "[data-slot=stops-line-next]",
    name: "plan",
    view: (lang) => `store#ready.${PLAN[lang]}`,
  },
  {
    circle: "[data-slot=lesson-picture]",
    name: "earth",
    share: 0.8304,
    shown: EARTH_SHOWN,
    view: () => "store#earth",
  },
  {
    act: showKeys,
    circle: "[data-slot=note-mark]",
    name: "chord",
    shown: CHORD_SHOWN,
    view: () => "store#lesson",
  },
  { circle: "[data-slot=call-turn]", name: "call", shown: CALL_SHOWN, view: (lang) => CALL[lang] },
  {
    // The words beside the microphone would be cut in half while it fills the frame.
    act: async (page) => {
      await page.addStyleTag({
        content: "[data-slot=call-turn] > :not(:first-child) { opacity: 0 }",
      });
    },
    circle: "[data-slot=call-turn]",
    name: "call-quiet",
    shown: CALL_SHOWN,
    view: (lang) => CALL[lang],
  },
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
  const viewport = page.viewportSize();
  const bottom = viewport?.height ?? 0;
  const client = await page.context().newCDPSession(page);
  const reach = radius * REACH;
  const left = Math.max(0, x - reach);
  const top = Math.max(0, y - reach);
  const width = Math.min(WIDTH, x + reach) - left;
  const height = Math.min(bottom, y + reach) - top;

  const { data } = await client.send("Page.captureScreenshot", {
    captureBeyondViewport: false,
    clip: { height, scale: RADIUS_PIXELS / radius, width, x: left, y: top },
    format: "png",
  });

  await writeFile(path, Buffer.from(data, "base64"));
  return { width, x: left, y: top };
}

async function capture(browser: Browser, { cut, lang, screen }: Job) {
  const name = `${screen.name}-${cut}`;

  const { page, screenshot } = await openPhone({
    base: studio,
    browser,
    height: (screen.shown ?? SHOWN)[cut],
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
      const close = await closeUp(page, circle, join(out, lang, `${name}-close.png`));
      circles[`${lang}/${name}`] = { ...circle, close };
    }

    await screenshot({ path: join(out, lang, `${name}.png`) });
  } catch (error) {
    throw new Error(`${lang}/${name}`, { cause: error });
  } finally {
    await page.close();
  }
}

/** The home page's goal box as the goal is typed. It's only typed: nothing is sent. */
async function captureGoal(browser: Browser, lang: Lang, cut: Cut) {
  const page = await browser.newPage({
    colorScheme: "light",
    deviceScaleFactor: PIECE_SCALE,
    hasTouch: true,
    isMobile: true,
    locale: LOCALE[lang],
    reducedMotion: "reduce",
    viewport: { height: GOAL_SHOWN[cut], width: WIDTH },
  });

  try {
    await page.goto(lang === "pt" ? `${SITE}/pt` : SITE);
    const field = page.locator("[data-slot=goal-field] textarea").first();
    await field.waitFor();

    // On a phone the site sets the words a few pixels in from "I want to" above them. Drawn in line.
    await field.evaluate((words) => {
      const box = words.closest("[data-slot=goal-field]");
      const label = box?.querySelector("label");
      const column = words.parentElement;

      if (label && column) {
        const inset = words.getBoundingClientRect().x - label.getBoundingClientRect().x;
        column.style.translate = `${-inset}px`;
      }
    });

    for (const [step, share] of TYPED.entries()) {
      const goal = GOAL[lang];
      await field.fill(goal.slice(0, Math.round(goal.length * share)));
      await page.evaluate((top) => window.scrollTo(0, top), GOAL_SCROLL[cut]);
      await page.waitForTimeout(SETTLE_MS);
      await page.screenshot({ path: join(out, lang, `goal-${step}-${cut}.png`) });
    }
  } finally {
    await page.close();
  }
}

const langs = ["en", "pt"] as const;
const cuts = ["wide", "tall"] as const;

const jobs: Job[] = langs.flatMap((lang) =>
  cuts.flatMap((cut) => screens.map((screen) => ({ cut, lang, screen }))),
);

await Promise.all(langs.map((lang) => mkdir(join(out, lang), { recursive: true })));
const browser = await chromium.launch();

try {
  await Promise.all(langs.flatMap((lang) => cuts.map((cut) => captureGoal(browser, lang, cut))));

  await Promise.all(
    Array.from({ length: WORKERS }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        await capture(browser, job);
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
