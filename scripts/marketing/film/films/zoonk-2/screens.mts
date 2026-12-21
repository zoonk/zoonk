/* oxlint-disable no-await-in-loop -- Each worker works one live screen at a time. */
/**
 * Captures the app's own pieces this film cuts out of paper, in both languages. With the studio
 * running: node film/films/zoonk-2/screens.mts <base url> <assets folder>
 */
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { type Browser, type Page, chromium } from "@playwright/test";
import { type Lang, frame, openPhone } from "../../../social/pieces.mts";
import { pick } from "../../../store/capture-demos.mts";

const WORKERS = 4;
const SETTLE_MS = 500;
const VERDICT_MS = 1200;

/** The goals typed in the opening. The last one is the goal whose plan opens. */
const GOALS = {
  en: ["ace the SAT", "switch careers", "understand black holes", "speak Spanish"],
  pt: ["falar inglês", "mudar de carreira", "entender buracos negros", "passar no Enem"],
} as const;

const PLAN = { en: "languagePlan", pt: "pt-BR" } as const;
const CALL = { en: "store#call.en-US", pt: "store#call" } as const;
const LIGHT = { en: "Both, depending on how you look", pt: "Os dois, dependendo" } as const;

type Screen = {
  act?: (page: Page, lang: Lang) => Promise<void>;
  name: string;
  pad?: number;
  range?: readonly [number, number];
  show: string;
  view: (lang: Lang) => string;
};

const slots = (...names: string[]) => names.map((name) => `[data-slot=${name}]`).join(",");
const question = slots("question-title", "answer-option");

async function check(page: Page) {
  await page.locator("[data-slot=question-main-action]:visible").first().click();
  await page.waitForTimeout(VERDICT_MS);
}

const screens: Screen[] = [
  ...GOALS.en.map((_, index) => ({
    act: async (page: Page, lang: Lang) => {
      await page
        .locator("[data-slot=goal-field] textarea")
        .first()
        .fill(GOALS[lang][index] ?? "");
    },
    name: `goal-${index}`,
    show: slots("goal-field"),
    view: (lang: Lang) => `store#goal.${PLAN[lang]}`,
  })),
  {
    name: "plan",
    pad: 16,
    show: slots("stops-line", "first-set"),
    view: (lang) => `store#ready.${PLAN[lang]}`,
  },
  {
    name: "call",
    pad: 18,
    range: [0, 2],
    show: slots("character-row", "learner-bubble"),
    view: (lang) => CALL[lang],
  },
  { name: "light-0", pad: 18, show: question, view: () => "lesson-light" },
  {
    act: async (page, lang) => {
      await page.getByText(LIGHT[lang]).first().click();
      await check(page);
    },
    name: "light-1",
    pad: 18,
    show: question,
    view: () => "lesson-light",
  },
  { name: "major", show: slots("piano-keyboard"), view: () => "store#move.keyboardFretboard" },
  { name: "minor", show: slots("piano-keyboard"), view: () => "store#lesson" },
  { name: "sql", pad: 14, show: slots("code-lines", "rich-table"), view: () => "lesson-sql" },
  { name: "exam-0", pad: 18, show: question, view: () => "exam-question" },
  {
    act: (page) => pick(page, "25%"),
    name: "exam-1",
    pad: 18,
    show: question,
    view: () => "exam-question",
  },
  {
    act: async (page) => {
      await pick(page, "25%");
      await check(page);
    },
    name: "exam-2",
    pad: 18,
    show: question,
    view: () => "exam-question",
  },
];

const [base, folder] = process.argv.slice(2);

if (!base || !folder) {
  throw new Error("Usage: node film/films/zoonk-2/screens.mts <base url> <assets folder>");
}

const studio: string = base;
const out = resolve(folder);

async function capture(browser: Browser, lang: Lang, screen: Screen) {
  const view = screen.view(lang);

  const { page, screenshot } = await openPhone({ base: studio, browser, lang, view });

  try {
    await screen.act?.(page, lang);

    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    });

    await page.waitForTimeout(SETTLE_MS);

    await screenshot({
      clip: await frame(page, { pad: screen.pad, range: screen.range, show: screen.show }),
      path: join(out, lang, `${screen.name}.png`),
    });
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
