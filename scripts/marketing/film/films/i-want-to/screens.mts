/**
 * Captures the app's own pieces this film shows, in both languages, with a sample plan about black
 * holes in them. With the studio running: node film/films/i-want-to/screens.mts <base url> <assets
 * folder>
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { type Browser, type Page, chromium } from "@playwright/test";
import { frame } from "../../../social/pieces.mts";
import { loadCapture } from "../../../still-capture.mts";
import { settle } from "../../../store/capture-scenes.mts";
import { type Lang } from "../../stage.mts";
import { WORDS } from "./words.mts";

const SETTLE_MS = 500;
const TIMEOUT_MS = 10_000;
const VERDICT_MS = 1200;
const PHONE = { height: 726, scale: 8, width: 360 };
/** For the box's words alone, which fill the frame while they're typed. */
const CLOSE_SCALE = 26;

/** The studio's sample plan and question, and the black hole ones this film puts in their place. */
const SAMPLE: Record<Lang, readonly (readonly [string, string])[]> = {
  en: [
    ["Getting around in Spanish", "Black holes"],
    ["Hail a taxi", "Why time slows down"],
    ["Give directions", "How gravity bends light"],
    ["Ask about the fare", "The point of no return"],
    ["Is light a wave or a particle?", "Near a black hole, time runs…"],
    ["Both, depending on how you look", "Slower than on Earth"],
    ["Only a wave", "Faster than on Earth"],
    ["Only a particle", "The same as on Earth"],
    [
      "Right: it spreads like a wave, and it arrives in packets like a particle.",
      "The stronger the gravity, the slower a clock runs.",
    ],
  ],
  pt: [
    ["Inglês para se locomover", "Buracos negros"],
    ["Chamar um táxi", "Por que o tempo desacelera"],
    ["Indicar o caminho", "Como a gravidade curva a luz"],
    ["Perguntar o preço", "O ponto sem volta"],
    ["A luz é uma onda ou uma partícula?", "Perto de um buraco negro, o tempo passa…"],
    ["Os dois, dependendo de como você olha", "Mais devagar que na Terra"],
    ["Só uma onda", "Mais rápido que na Terra"],
    ["Só uma partícula", "No mesmo ritmo da Terra"],
    [
      "Certo: a luz se propaga como onda e chega em pacotes, como uma partícula.",
      "Quanto mais forte a gravidade, mais devagar o relógio anda.",
    ],
  ],
};

const slots = (...names: string[]) => names.map((name) => `[data-slot=${name}]`).join(",");
const question = slots("question-title", "answer-option");

const [base, folder] = process.argv.slice(2);

if (!base || !folder) {
  throw new Error("Usage: node film/films/i-want-to/screens.mts <base url> <assets folder>");
}

const studio: string = base;
const out = resolve(folder);

async function open(browser: Browser, lang: Lang, view: string, scale = PHONE.scale) {
  const page = await browser.newPage({
    colorScheme: "light",
    deviceScaleFactor: scale,
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
    viewport: { height: PHONE.height, width: PHONE.width },
  });

  page.setDefaultTimeout(TIMEOUT_MS);

  await page.route("**/demo/**", async (route) => {
    const response = await route.fetch();
    const body = await response.text();

    await route.fulfill({
      body: SAMPLE[lang].reduce((text, [from, to]) => text.replaceAll(from, to), body),
      response,
    });
  });

  const screenshot = await loadCapture(page, `${studio}/${lang}/demo/${view}`);
  await settle(page);
  return { page, screenshot };
}

async function blur(page: Page) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });

  await page.waitForTimeout(SETTLE_MS);
}

/** The app's own main button, as a page with one draws it. */
async function buttonClass(browser: Browser, lang: Lang) {
  const { page } = await open(browser, lang, "store#ready.languagePlan");
  const name = await page.locator("button:visible").last().getAttribute("class");
  await page.close();
  return name ?? "";
}

/**
 * The goal box with the goal typed and its button in it, as the home page shows it, and where each
 * letter ends, so the film can type it. `near` saves only the line of words, much sharper.
 */
async function box(browser: Browser, lang: Lang, near: boolean) {
  const [name, { page, screenshot }] = await Promise.all([
    buttonClass(browser, lang),
    open(browser, lang, "store#goal.languagePlan", near ? CLOSE_SCALE : PHONE.scale),
  ]);

  await page.locator("[data-slot=goal-field] textarea").first().fill(WORDS[lang].goal);

  await page.evaluate(
    ({ classes, words }) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = classes;
      button.classList.remove("w-full", "flex-1", "grow");
      button.classList.add("shrink-0", "grow-0", "basis-auto", "rounded-md", "px-4");
      button.textContent = words;
      const controls = document.querySelector("[data-slot=goal-field]")?.lastElementChild;
      controls?.append(button);
    },
    { classes: name, words: WORDS[lang].build },
  );

  await blur(page);
  const clip = await frame(page, { show: slots("goal-field") });

  const places = await page.evaluate(
    ({ left, top }) => {
      const field = document.querySelector<HTMLTextAreaElement>("[data-slot=goal-field] textarea");
      const button = document.querySelector("[data-slot=goal-field] button");
      const context = document.createElement("canvas").getContext("2d");

      if (!field || !button || !context) {
        throw new Error("No goal box to measure");
      }

      const style = getComputedStyle(field);
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      context.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
      const words = field.getBoundingClientRect();
      const press = button.getBoundingClientRect();
      const begin = words.left - left + Number(style.paddingLeft.replace("px", ""));

      return {
        button: {
          height: press.height,
          width: press.width,
          x: press.left - left,
          y: press.top - top,
        },
        letters: Array.from(
          { length: field.value.length + 1 },
          (_, end) => begin + (context.measureText(field.value.slice(0, end)).width ?? 0),
        ),
        line: {
          height: Number(style.lineHeight.replace("px", "")),
          y: words.top - top + Number(style.paddingTop.replace("px", "")),
        },
      };
    },
    { left: clip.x, top: clip.y },
  );

  if (near) {
    await screenshot({
      clip: { height: places.line.height, width: clip.width, x: clip.x, y: clip.y + places.line.y },
      path: join(out, lang, "line.png"),
    });
  } else {
    await screenshot({ clip, path: join(out, lang, "box.png") });

    await writeFile(
      join(out, lang, "box.json"),
      JSON.stringify({ height: clip.height, width: clip.width, ...places }),
    );
  }

  await page.close();
}

async function plan(browser: Browser, lang: Lang) {
  const { page, screenshot } = await open(browser, lang, "store#ready.languagePlan");
  await blur(page);

  await screenshot({
    clip: await frame(page, { pad: 16, show: slots("stops-line", "first-set") }),
    path: join(out, lang, "plan.png"),
  });

  await page.close();
}

/** The question before an answer, with one picked, and once it's right. */
async function answer(browser: Browser, lang: Lang) {
  const { page, screenshot } = await open(browser, lang, "lesson-light");

  const save = async (name: string) => {
    await blur(page);

    await screenshot({
      clip: await frame(page, { pad: 18, show: question }),
      path: join(out, lang, `${name}.png`),
    });
  };

  await save("question-0");
  await page.locator(slots("answer-option")).first().click();
  await save("question-1");
  await page.locator("[data-slot=question-main-action]:visible").first().click();
  await page.waitForTimeout(VERDICT_MS);
  await save("question-2");

  await screenshot({
    clip: await frame(page, { pad: 16, show: slots("verdict-header", "verdict-reason") }),
    path: join(out, lang, "verdict.png"),
  });

  await page.close();
}

// A page whose text was changed on its way counts as a public one, which may not reach the local server.
const browser = await chromium.launch({ args: ["--disable-features=LocalNetworkAccessChecks"] });

try {
  await Promise.all(
    (["en", "pt"] as const).map(async (lang) => {
      await mkdir(join(out, lang), { recursive: true });

      await Promise.all([
        box(browser, lang, false),
        box(browser, lang, true),
        plan(browser, lang),
        answer(browser, lang),
      ]);
    }),
  );
} finally {
  await browser.close();
}
