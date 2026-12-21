/* oxlint-disable no-magic-numbers -- Capture heights in CSS pixels, chosen so no screen has a blank band. */
/* oxlint-disable no-await-in-loop -- Each worker captures one live screen at a time. */
/**
 * Captures the app screens the film shows on its 3D cards, in both languages. With the studio
 * running: node film/screens.mts <base url> <out folder>
 */
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { type Page, chromium } from "@playwright/test";
import { z } from "zod";
import { loadCapture } from "../still-capture.mts";
import { pick } from "../store/capture-demos.mts";
import { settle } from "../store/capture-scenes.mts";

type Lang = "en" | "pt";
const MARKET = { en: "en-US", pt: "pt-BR" } as const;
const WIDTH = 360;
/** Narrower than a phone, so the goal reads large on a card seen from across a room. */
const GOAL_WIDTH = 270;
const SCALE = 5;
const WORKERS = 4;

/** Four for the opening, the empty box, and four more for the close. */
const GOALS = {
  en: [
    "ace the SAT",
    "speak Spanish",
    "switch careers",
    "explore space",
    "",
    "learn to code",
    "read music",
    "ace chemistry",
    "understand AI",
  ],
  pt: [
    "passar no Enem",
    "falar inglês",
    "mudar de carreira",
    "entender o espaço",
    "",
    "programar",
    "ler partituras",
    "ir bem em química",
    "entender IA",
  ],
} as const;

type Screen = {
  act?: (page: Page, lang: Lang) => Promise<void>;
  height?: number;
  name: string;
  width?: number;
  show?: string;
  view: (lang: Lang) => string;
};

async function nameLayers(page: Page) {
  const known = await page.locator("[data-store-scene]").getAttribute("data-layers");

  for (const label of z.array(z.string()).parse(JSON.parse(known ?? "[]"))) {
    await pick(page, label);
  }
}

const screens: Screen[] = [
  ...GOALS.en.map((_, index) => ({
    act: async (page: Page, lang: Lang) => {
      await page.locator("[data-slot=goal-field] textarea").fill(GOALS[lang][index] ?? "");
    },
    height: 692,
    name: `goal-${index}`,
    show: "[data-slot=goal-field]",
    view: () => "store#goal.plan",
    width: GOAL_WIDTH,
  })),
  { height: 560, name: "ready", view: (lang) => `store#ready.${lang === "en" ? "plan" : "pt-BR"}` },
  { height: 640, name: "lesson", view: () => "store#lesson" },
  { height: 660, name: "balance", view: () => "store#balance" },
  { act: nameLayers, height: 740, name: "earth", view: () => "store#earth" },
  { height: 961, name: "exam", view: (lang) => `store#exam.${MARKET[lang]}` },
  {
    height: 600,
    name: "call",
    view: (lang) => (lang === "en" ? "store#call.en-US" : "store#call"),
  },
  { height: 470, name: "duel", view: () => "duel" },
  {
    act: async (page) => page.getByRole("radio").first().click(),
    height: 470,
    name: "duel-picked",
    view: () => "duel",
  },
  { height: 600, name: "tutor", view: () => "store#tutor" },
];

const [base = "http://127.0.0.1:5199", out] = process.argv.slice(2);

if (!out || base.startsWith("-")) {
  throw new Error("Usage: node film/screens.mts <base url> <out folder>");
}

const browser = await chromium.launch();

async function capture(folder: string, lang: Lang, screen: Screen) {
  const page = await browser.newPage({
    colorScheme: "light",
    deviceScaleFactor: SCALE,
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
    viewport: { height: screen.height ?? 740, width: screen.width ?? WIDTH },
  });

  try {
    const shot = await loadCapture(page, `${base}/${lang}/demo/${screen.view(lang)}`);
    await settle(page);
    await screen.act?.(page, lang);

    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    });

    await page.mouse.move(0, 0);
    await page.waitForTimeout(400);

    const path = join(folder, lang, `${screen.name}.png`);

    await (screen.show ? page.locator(screen.show).first().screenshot({ path }) : shot({ path }));
  } finally {
    await page.close();
  }
}

const jobs = (["en", "pt"] as const).flatMap((lang) => screens.map((screen) => ({ lang, screen })));

await Promise.all(
  (["en", "pt"] as const).map((lang) => mkdir(join(out, lang), { recursive: true })),
);

try {
  await Promise.all(
    Array.from({ length: WORKERS }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        await capture(out, job.lang, job.screen);
      }
    }),
  );
} finally {
  await browser.close();
}
