/* oxlint-disable no-await-in-loop -- A learner's taps, one after another on one live screen. */
/**
 * Captures the app's own pieces that open inside the stars, one picture per tap, in both languages.
 * With the studio running: node film/films/start-anywhere/screens.mts <base url> <assets folder>
 */
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { type Browser, type Page, chromium } from "@playwright/test";
import { type Lang, frame, openPhone } from "../../../social/pieces.mts";
import { pick } from "../../../store/capture-demos.mts";
import { DRAG, dragged } from "./triangle.mts";
import { REPLY, STORY, TRIANGLE } from "./words.mts";

const SETTLE_MS = 500;
const VERDICT_MS = 1200;
const QUICK_MS = 60;
const TALL = 960;

/** Left and right by turns: two bags off each side, then one weight. */
const SCALE_TAPS = [0, 2, 0, 2, 1, 3];

type Shoot = (
  name: string,
  shown: { pad?: number; range?: readonly [number, number]; show: string },
) => Promise<void>;

type Screen = {
  height?: number;
  steps: (page: Page, shoot: Shoot, lang: Lang) => Promise<void>;
  view: string;
};

const slots = (...names: string[]) => names.map((name) => `[data-slot=${name}]`).join(",");
const verdict = { show: slots("verdict-header") };

/** Names a part of a screen that has no `data-slot` of its own. Runs in the page. */
function mark(node: Element, name: string) {
  if (node instanceof HTMLElement || node instanceof SVGElement) {
    node.dataset.film = name;
  }
}

/** Puts this film's own sample words where a screen's sample words are. */
async function rewrite(page: Page, from: string, to: string) {
  const words = page.getByText(from, { exact: true }).filter({ visible: true }).last();

  await words.evaluate((node, text) => {
    node.textContent = text;
  }, to);
}

async function check(page: Page) {
  await page.locator("[data-slot=question-main-action]:visible").first().click();
  await page.waitForTimeout(VERDICT_MS);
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
      const taps = page.locator("[data-slot=balance-controls] button");

      const both = async (index: number) => {
        await shoot(`scale-${index}`, { pad: 6, show: "[data-film=scale]" });
        await shoot(`keys-${index}`, { show: "[data-film=keys]" });
      };

      const canvas = page.locator("[data-slot=activity-canvas]");
      await canvas.locator("svg").first().evaluate(mark, "scale");
      await canvas.locator("p").first().evaluate(mark, "scale");
      await canvas.locator("[data-slot=balance-controls] > div").first().evaluate(mark, "keys");

      await shoot("scale-title", { show: slots("question-title") });
      await both(0);

      for (const [index, tap] of SCALE_TAPS.entries()) {
        await taps.nth(tap).click();
        await page.waitForTimeout(VERDICT_MS);
        await both(index + 1);
      }

      const split = taps.nth(SCALE_TAPS.length - 2);
      await split.evaluate(mark, "split");
      await shoot("split", { show: "[data-film=split]" });
      await split.click();
      await page.waitForTimeout(VERDICT_MS);
      await both(SCALE_TAPS.length + 1);
    },
    view: "store#balance",
  },
  {
    height: 646,
    async steps(page, shoot, lang) {
      const both = async (index: number) => {
        await shoot(`talk-${index}`, { pad: 12, show: slots("reply-partner", "word-answer") });
        await shoot(`bank-${index}`, { pad: 12, show: slots("word-bank") });
      };

      await both(0);

      for (const [index, word] of REPLY[lang].entries()) {
        await pick(page, word);
        await page.waitForTimeout(SETTLE_MS);
        await both(index + 1);
      }

      await check(page);
      await shoot("talk-right", { pad: 12, show: slots("reply-partner", "word-answer") });
      await shoot("talk-verdict", verdict);
    },
    view: "lesson-dialogue",
  },
  {
    async steps(page, shoot, lang) {
      const { prompt, question } = TRIANGLE[lang];
      const canvas = page.locator("[data-slot=activity-canvas]");
      const corner = canvas.getByRole("slider").nth(1);
      const box = await corner.boundingBox();

      if (!box) {
        throw new Error("The triangle has no corner to drag");
      }

      await rewrite(page, "Move a corner and watch the angles.", prompt);
      await rewrite(page, "What do the three angles add up to?", question);
      await canvas.locator("svg").first().evaluate(mark, "triangle");

      const both = async (name: number | string) => {
        await shoot(`triangle-${name}`, { show: "[data-film=triangle]" });
        await shoot(`sum-${name}`, { show: slots("activity-readout") });
      };

      await shoot("triangle-title", { show: slots("question-title") });
      const [left, top] = [box.x + box.width / 2, box.y + box.height / 2];
      await page.mouse.move(left, top);
      await page.mouse.down();

      for (let step = 0; step <= DRAG.steps; step += 1) {
        const { x, y } = dragged(step / DRAG.steps);
        await page.mouse.move(left + x, top + y);
        await page.waitForTimeout(QUICK_MS);
        await both(step);
      }

      await page.mouse.up();
      const ask = { show: slots("activity-numeric-check") };
      const answer = page.locator("[data-slot=activity-numeric-check] input").first();
      await shoot("ask-0", ask);
      await answer.fill("180");
      await answer.blur();
      await shoot("ask-1", ask);
      await check(page);
      await both("right");
      await shoot("triangle-verdict", verdict);
    },
    view: "store#move.geometryBoard",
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
    view: screen.view,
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
