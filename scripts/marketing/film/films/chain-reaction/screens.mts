/* oxlint-disable no-await-in-loop -- Each worker works one live screen at a time. */
/**
 * Captures the whole screens this film's phones show, in both languages. With the studio running:
 * node film/films/chain-reaction/screens.mts <base url> <assets folder> [screen,screen]
 */
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { type Browser, type Page, chromium } from "@playwright/test";
import { PIECE_SCALE } from "../../../social/pieces.mts";
import { loadCapture } from "../../../still-capture.mts";
import { pick } from "../../../store/capture-demos.mts";
import { settle } from "../../../store/capture-scenes.mts";
import { type Lang } from "../../stage.mts";

const WORKERS = 4;
const SETTLE_MS = 700;
const VERDICT_MS = 1200;
const TIMEOUT_MS = 10_000;
/** A phone's whole screen, on the narrow side so its words are large. */
const PHONE = { height: 591, width: 280 };
/** For a question whose answer needs more room, or the screen scrolls its first line away. */
const ROOMY = { height: 663, width: 314 };

const PLAN = { en: "languagePlan", pt: "pt-BR" } as const;
const CALL = { en: "store#call.en-US", pt: "store#call" } as const;

/** What the first phone asks, the goal in it and its button. */
const START = {
  en: { ask: "What do you want to learn?", build: "Build my plan", goal: "speak Spanish" },
  pt: { ask: "O que você quer aprender?", build: "Montar meu plano", goal: "falar inglês" },
} as const;

/** The studio's sample call and plan, and what this film puts in their place. */
const SAMPLE: Record<Lang, readonly (readonly [string, string])[]> = {
  en: [
    ["Renting an apartment", "Ordering coffee"],
    ["Landlord", "Barista"],
    ["¡Hola! Soy Lucía. ¿Llamas por el departamento?", "¡Hola! ¿Qué te sirvo?"],
    ["Sí. ¿Cuánto es de renta?", "Un café con leche, por favor."],
    ["Son ocho mil pesos al mes.", "¿Para aquí o para llevar?"],
    ["¿Incluye la luz?", "Para llevar, gracias."],
  ],
  pt: [
    ["Alugar um apartamento", "Pedir um café"],
    ["Proprietária", "Barista"],
    ["Hi, it’s Emma. Are you calling about the flat?", "Hi! What can I get you?"],
    ["Yes. How much is the rent?", "A coffee with milk, please."],
    ["It’s £900 a month.", "For here or to go?"],
    ["Is the electricity included?", "To go, thanks."],
  ],
};

type Screen = {
  act?: (page: Page, lang: Lang) => Promise<void>;
  name: string;
  view: (lang: Lang) => string;
};

async function answer(page: Page) {
  await pick(page, "25%");
  await page.locator("[data-slot=question-main-action]:visible").first().click();
  await page.waitForTimeout(VERDICT_MS);
}

/** The app's start screen: its title, the goal box with the goal typed and its main button. */
async function start(page: Page, lang: Lang) {
  const { ask, build, goal } = START[lang];
  await page.locator("[data-slot=goal-field] textarea").first().fill(goal);

  await page.evaluate(
    ({ title, words }) => {
      const field = document.querySelector<HTMLElement>("[data-slot=goal-field]");
      const heading = document.createElement("h1");
      heading.className = "text-3xl font-semibold tracking-tight text-balance";
      heading.style.cssText = "margin: 52px 0 18px; font-size: 32px; line-height: 1.12";
      heading.textContent = title;
      const button = document.createElement("button");
      button.className = "bg-primary text-primary-foreground rounded-xl font-medium";

      // Where the machine's finger lands.
      button.style.cssText =
        "position: fixed; top: 73.5%; left: 16px; right: 16px; height: 58px; font-size: 21px";

      button.textContent = words;
      field?.before(heading);
      document.body.append(button);

      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    { title: ask, words: build },
  );
}

/** The call up to one of its lines. */
const upTo = (lines: number) => async (page: Page) => {
  await page.locator("[role=log]").evaluate((log, shown) => {
    for (const line of [...log.querySelectorAll<HTMLElement>(":scope > [lang]")].slice(shown)) {
      line.style.visibility = "hidden";
    }
  }, lines);
};

/** Takes one weight off a side of the app's own balance, which tips it. */
const take = (sides: readonly number[]) => async (page: Page) => {
  for (const side of sides) {
    await page.getByRole("button", { name: /1/u }).nth(side).click();
    await page.waitForTimeout(VERDICT_MS);
  }
};

const screens: Screen[] = [
  { act: start, name: "start", view: (lang) => `store#goal.${PLAN[lang]}` },
  { name: "ready", view: () => "store#ready.languagePlan" },
  { act: take([0]), name: "balance-0", view: () => "store#balance" },
  { act: take([0, 1]), name: "balance-1", view: () => "store#balance" },
  ...[1, 2].map((lines) => ({
    act: upTo(lines),
    name: `call-${lines}`,
    view: (lang: Lang) => CALL[lang],
  })),
  { name: "exam-0", view: () => "exam-question" },
  { act: answer, name: "exam-1", view: () => "exam-question" },
];

const [base, folder, only] = process.argv.slice(2);

if (!base || !folder) {
  throw new Error("Usage: node film/films/chain-reaction/screens.mts <base url> <assets folder>");
}

const studio: string = base;
const out = resolve(folder);

async function capture(browser: Browser, lang: Lang, screen: Screen) {
  const page = await browser.newPage({
    colorScheme: "light",
    deviceScaleFactor: PIECE_SCALE,
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
    viewport: lang === "pt" && screen.name.startsWith("exam") ? ROOMY : PHONE,
  });

  page.setDefaultTimeout(TIMEOUT_MS);

  const screenshot = await loadCapture(page, `${studio}/${lang}/demo/${screen.view(lang)}`);
  await settle(page);

  await page.evaluate((words) => {
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);

    while (texts.nextNode()) {
      const { currentNode: text } = texts;
      const said = words.find(([from]) => text.nodeValue?.includes(from));
      text.nodeValue = said ? (text.nodeValue?.replace(...said) ?? "") : text.nodeValue;
    }
  }, SAMPLE[lang]);

  try {
    await screen.act?.(page, lang);
    await page.waitForTimeout(SETTLE_MS);
    await screenshot({ path: join(out, lang, `${screen.name}.png`) });
  } catch (error) {
    throw new Error(`${lang}/${screen.name}`, { cause: error });
  } finally {
    await page.close();
  }
}

const langs = ["en", "pt"] as const;
const names = only?.split(",");
const wanted = screens.filter(({ name }) => !names || names.includes(name));
const jobs = langs.flatMap((lang) => wanted.map((screen) => ({ lang, screen })));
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
