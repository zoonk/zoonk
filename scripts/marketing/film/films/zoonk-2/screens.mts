/**
 * Captures the app's own pieces this film cuts out of paper, in both languages. With the studio
 * running: node film/films/zoonk-2/screens.mts <base url> <assets folder>
 */
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import { check } from "../../../social/lesson-steps.mts";
import { type Piece, capturePieces, slots } from "../../../social/pieces.mts";
import { pick } from "../../../store/capture-demos.mts";

const GOALS = {
  en: ["ace the SAT", "switch careers", "understand black holes", "speak Spanish"],
  pt: ["falar inglês", "mudar de carreira", "entender buracos negros", "passar no Enem"],
} as const;

const LIGHT = { en: "Both, depending on how you look", pt: "Os dois, dependendo" } as const;

const question = slots("question-title", "answer-option");

const goals = Object.fromEntries(
  GOALS.en.map((_, index): [string, Piece] => [
    `goal-${index}`,
    {
      act: async (page, lang) => {
        await page
          .locator("[data-slot=goal-field] textarea")
          .first()
          .fill(GOALS[lang][index] ?? "");
      },
      show: slots("goal-field"),
      view: { en: "store#goal.languagePlan", pt: "store#goal.pt-BR" },
    },
  ]),
);

const PIECES: Record<string, Piece> = {
  ...goals,
  call: {
    pad: 18,
    range: [0, 2],
    show: slots("character-row", "learner-bubble"),
    view: { en: "store#call.en-US", pt: "store#call" },
  },
  "exam-0": { pad: 18, show: question, view: "exam-question" },
  "exam-1": { act: (page) => pick(page, "25%"), pad: 18, show: question, view: "exam-question" },
  "exam-2": {
    act: async (page) => {
      await pick(page, "25%");
      await check(page);
    },
    pad: 18,
    show: question,
    view: "exam-question",
  },
  "light-0": { pad: 18, show: question, view: "lesson-light" },
  "light-1": {
    act: async (page, lang) => {
      await page.getByText(LIGHT[lang]).first().click();
      await check(page);
    },
    pad: 18,
    show: question,
    view: "lesson-light",
  },
  major: { show: slots("piano-keyboard"), view: "store#move.keyboardFretboard" },
  minor: { show: slots("piano-keyboard"), view: "store#lesson" },
  plan: {
    pad: 16,
    show: slots("stops-line", "first-set"),
    view: { en: "store#ready.languagePlan", pt: "store#ready.pt-BR" },
  },
  sql: { pad: 14, show: slots("code-lines", "rich-table"), view: "lesson-sql" },
};

const [base, folder] = process.argv.slice(2);

if (!base || !folder) {
  throw new Error("Usage: node film/films/zoonk-2/screens.mts <base url> <assets folder>");
}

const out = resolve(folder);
const browser = await chromium.launch();

try {
  await capturePieces({ base, browser, lang: "en", out: join(out, "en") }, PIECES);
  await capturePieces({ base, browser, lang: "pt", out: join(out, "pt") }, PIECES);
} finally {
  await browser.close();
}
