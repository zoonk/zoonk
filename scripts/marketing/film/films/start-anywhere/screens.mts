/* oxlint-disable no-await-in-loop -- A learner's taps, one after another on one live screen. */
/**
 * Captures the app's own pieces that open inside the stars, one picture per tap, in both languages.
 * With the studio running: node film/films/start-anywhere/screens.mts <base url> <assets folder>
 */
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { type Browser, type Page, chromium } from "@playwright/test";
import { check } from "../../../social/lesson-steps.mts";
import { type Lang, frame, openPhone, slots } from "../../../social/pieces.mts";
import { pick } from "../../../store/capture-demos.mts";
import { SLIDE } from "./moves.mts";
import { EXAM, REPLY, STORY } from "./words.mts";

const SETTLE_MS = 500;
const QUICK_MS = 60;
const TALL = 960;

/** The scale's weight, one press of the arrow at a time. */
const WEIGHTS = ["tip", "level"] as const;

type Shoot = (
  name: string,
  shown: { pad?: number; range?: readonly [number, number]; show: string },
) => Promise<void>;

type Screen = {
  height?: number;
  steps: (page: Page, shoot: Shoot, lang: Lang) => Promise<void>;
  view: string | Record<Lang, string>;
};

const verdict = { show: slots("verdict-header") };

/** Names a part of a screen that has no `data-slot` of its own. Runs in the page. */
function mark(node: Element, name: string) {
  if (node instanceof HTMLElement || node instanceof SVGElement) {
    node.dataset.film = name;
  }
}

async function rewrite(page: Page, from: string, to: string) {
  const words = page.getByText(from, { exact: true }).filter({ visible: true }).last();

  await words.evaluate((node, text) => {
    node.textContent = text;
  }, to);
}

const screens: Screen[] = [
  {
    async steps(page, shoot, lang) {
      const box = page.locator("[data-slot=goal-field] textarea").first();
      await page.addStyleTag({ content: "[data-slot=goal-example]{visibility:hidden}" });

      for (let typed = 0; typed <= STORY[lang].goal.length; typed += 1) {
        await box.fill(STORY[lang].goal.slice(0, typed));
        await box.blur();
        await page.waitForTimeout(60);
        await shoot(`goal-${typed}`, { show: slots("goal-field") });
      }
    },
    view: "store#goal.plan",
  },
  {
    async steps(page, shoot, lang) {
      const { lessons, title } = STORY[lang];

      const sample = {
        en: ["Algebra basics", "What is a variable?", "Solve for x", "Check your solution"],
        pt: ["Álgebra básica", "O que é uma variável?", "Como isolar o x", "Conferir a solução"],
      }[lang];

      for (const [index, text] of [title, ...lessons].entries()) {
        await rewrite(page, sample[index] ?? "", text);
      }

      await shoot("plan", { pad: 16, show: slots("stops-line", "first-set") });
      const start = page.locator("button").filter({ visible: true }).last();
      await start.evaluate(mark, "start");
      await shoot("start", { show: "[data-film=start]" });
    },
    view: "store#ready.plan",
  },
  {
    async steps(page, shoot) {
      const scale = { pad: 6, show: `${slots("activity-output-readouts")},[data-film=scale]` };

      const keys = { pad: 4, show: "[data-film=keys]" };

      const canvas = page.locator("[data-slot=activity-canvas]");
      const weight = page.locator("[data-slot=slider]").first();
      await canvas.locator("svg").first().evaluate(mark, "scale");
      await weight.evaluate(mark, "keys");
      await shoot("scale-title", { show: slots("question-title") });
      await shoot("scale-start", scale);
      await shoot("keys-start", keys);
      await weight.locator("input").focus();

      for (const name of WEIGHTS) {
        await page.keyboard.press("ArrowRight");
        await page.waitForTimeout(SETTLE_MS);
        await shoot(`scale-${name}`, scale);
        await shoot(`keys-${name}`, keys);
      }

      await check(page);
      await shoot("scale-verdict", verdict);
    },
    view: "store#balance",
  },
  {
    height: 646,
    async steps(page, shoot, lang) {
      const both = async (name: number | string) => {
        await shoot(`say-${name}`, { pad: 4, show: slots("word-answer") });
        await shoot(`bank-${name}`, { pad: 4, show: slots("word-bank") });
      };

      await shoot("who", { pad: 4, show: slots("reply-partner", "bubble") });
      await both(0);

      for (const [index, word] of REPLY[lang].entries()) {
        await pick(page, word);
        await page.waitForTimeout(SETTLE_MS);
        await both(index + 1);
      }

      await check(page);
      await shoot("say-right", { pad: 4, show: slots("word-answer") });
      await shoot("talk-verdict", verdict);
    },
    view: "lesson-dialogue",
  },
  {
    async steps(page, shoot, lang) {
      for (const [from, to] of Object.entries(EXAM[lang])) {
        await rewrite(page, from, to);
      }

      const { best, from, past, step } = SLIDE[lang];
      const slider = page.locator("[data-slot=slider]").first();
      await slider.evaluate(mark, "slider");
      const curve = { pad: 4, show: `${slots("activity-output-readouts")},[data-film=slider]` };
      await shoot("curve-title", { show: slots("question-title") });
      await slider.locator("input").focus();

      for (let value = from; value < past; value += step) {
        await shoot(`curve-${value / step}`, curve);
        await page.keyboard.press("ArrowRight");
        await page.waitForTimeout(QUICK_MS);
      }

      await shoot(`curve-${past / step}`, curve);

      for (let value = past; value > best; value -= step) {
        await page.keyboard.press("ArrowLeft");
      }

      await check(page);
      await shoot("curve-verdict", verdict);
    },
    view: { en: SLIDE.en.view, pt: SLIDE.pt.view },
  },
];

const [base, folder] = process.argv.slice(2);

if (!base || !folder) {
  throw new Error("Usage: node film/films/start-anywhere/screens.mts <base url> <assets folder>");
}

const studio: string = base;
const out = resolve(folder);

async function capture(browser: Browser, lang: Lang, screen: Screen) {
  const height = screen.height ?? TALL;

  const { page, screenshot } = await openPhone({
    base: studio,
    browser,
    height,
    lang,
    view: typeof screen.view === "string" ? screen.view : screen.view[lang],
  });

  await page.waitForTimeout(SETTLE_MS);

  await screen.steps(
    page,
    async (name, shown) => {
      await screenshot({ clip: await frame(page, shown), path: join(out, lang, `${name}.png`) });
    },
    lang,
  );

  await page.close();
}

const langs = ["en", "pt"] as const;
await Promise.all(langs.map((lang) => mkdir(join(out, lang), { recursive: true })));
const browser = await chromium.launch();

try {
  await Promise.all(
    langs.flatMap((lang) => screens.map((screen) => capture(browser, lang, screen))),
  );
} finally {
  await browser.close();
}
