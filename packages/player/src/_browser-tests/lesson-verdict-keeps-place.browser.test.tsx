import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { atViewport } from "../_test-utils/browser-viewport";
import { onDevice } from "../_test-utils/device-media";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { LESSON_CONTENT_ID } from "../lesson/_utils/lesson-focus";
import { buildLesson } from "../preview/preview-lesson";
import { contentStep, languageStep, teachingStep } from "../preview/preview-steps";

const SIZES = [
  { height: 844, name: "on a phone", width: 390 },
  { height: 800, name: "on a wide screen", width: 1280 },
] as const;

const RIGHT_OPTION = "Where the electron is most likely to be found";
const WRONG_OPTION = "The electron's exact path";
const RIGHT_WORDS = [/^quanto$/iu, /^é$/iu, /^o$/iu, /^aluguel\?$/iu];
const WRONG_WORDS = [/^quanto$/iu, /^é$/iu, /^o$/iu, /^renda$/iu];

function verdict() {
  return page.getByRole("region", { name: "Answer feedback" });
}

function mainAction(name: RegExp) {
  return page.getByRole("button", { name });
}

/** Where a piece sits on the lesson's page, whatever the page scrolled to keep the answer over the bar. */
function placeOf(element: Element) {
  const scrolled = document.querySelector(`#${LESSON_CONTENT_ID}`)?.scrollTop ?? 0;
  return Math.round(element.getBoundingClientRect().top + scrolled);
}

function answerLine() {
  return placeOf(page.getByRole("group", { name: "Your answer" }).element());
}

function optionPlaces() {
  return [WRONG_OPTION, RIGHT_OPTION].map((name) =>
    placeOf(page.getByRole("radio", { name }).element()),
  );
}

function atSize(size: (typeof SIZES)[number], play: () => Promise<void>) {
  return onDevice({ reducedMotion: "reduce" }, () => atViewport(size, play));
}

async function build(words: readonly RegExp[]) {
  const bank = page.getByRole("group", { name: "Word bank" });

  for (const word of words) {
    // oxlint-disable-next-line no-await-in-loop -- The words go in one at a time, in order.
    await bank.getByRole("button", { name: word }).click();
  }
}

function byEar() {
  return languageStep("listening", {}, { sound: true });
}

function writingStep() {
  return contentStep("typedAnswer", {
    content: { ...playableStepContent.typedAnswer, acceptedAnswers: [] },
  });
}

describe("what's above a lesson's question when its verdict arrives", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(SIZES)(
    "keeps the question where it is under “Writing is off for today”, with Turn back on's room held, $name",
    async (size) => {
      await atSize(size, async () => {
        const lesson = buildLesson([writingStep(), teachingStep("check"), teachingStep("summary")]);
        renderLessonPlayer({ lesson });

        await page.getByRole("button", { name: "Screen options" }).click();
        await page.getByRole("menuitem", { name: "Skip writing questions today" }).click();

        const notice = page.getByRole("status").filter({ hasText: "Writing is off for today." });

        await expect.element(notice).toBeVisible();
        await expect.element(page.getByRole("button", { name: "Turn back on" })).toBeVisible();

        const before = optionPlaces();

        await page.getByRole("radio", { name: WRONG_OPTION }).click();
        await mainAction(/^Check/u).click();

        await expect.element(verdict().getByText("Not quite")).toBeVisible();

        expect(optionPlaces()).toStrictEqual(before);
        await expect.element(notice).toBeVisible();
        await expect.element(page.getByText("Turn back on")).not.toBeVisible();
      });
    },
  );

  it.each(
    SIZES.flatMap((size) => [
      { ...size, option: RIGHT_OPTION, said: "Correct!", try: "a right answer" },
      { ...size, option: WRONG_OPTION, said: "Not quite", try: "a second miss" },
    ]),
  )("keeps “Again” over a question asked again through $try, $name", async (size) => {
    await atSize(size, async () => {
      const lesson = buildLesson([teachingStep("check"), teachingStep("summary")]);
      renderLessonPlayer({ lesson });

      await page.getByRole("radio", { name: WRONG_OPTION }).click();
      await mainAction(/^Check/u).click();
      await mainAction(/^Continue/u).click();
      await mainAction(/^Continue/u).click();

      const again = page.getByText("Again", { exact: true });

      await expect.element(again).toBeVisible();

      const before = optionPlaces();

      await page.getByRole("radio", { name: size.option }).click();
      await mainAction(/^Check/u).click();

      await expect.element(verdict().getByText(size.said)).toBeVisible();

      expect(optionPlaces()).toStrictEqual(before);
      await expect.element(again).toBeVisible();
    });
  });

  it.each(SIZES)(
    "keeps a sentence built by ear where it is through a first miss, a second one and a right answer, $name",
    async (size) => {
      vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();

      await atSize(size, async () => {
        const lesson = buildLesson([byEar(), byEar(), teachingStep("summary")]);

        renderLessonPlayer({ lesson });

        const wayOut = page.getByRole("button", { name: "I can't listen now" });

        await expect.element(wayOut).toBeVisible();

        const before = answerLine();

        await build(WRONG_WORDS);
        await mainAction(/^Check/u).click();

        await expect.element(mainAction(/^Try again/u)).toBeVisible();
        expect(answerLine()).toBe(before);

        await mainAction(/^Try again/u).click();

        await expect.element(wayOut).toBeVisible();
        expect(answerLine()).toBe(before);

        await mainAction(/^Check/u).click();

        await expect.element(verdict().getByText("Not quite")).toBeVisible();
        expect(answerLine()).toBe(before);
        await expect.element(page.getByText("I can't listen now")).not.toBeVisible();

        await mainAction(/^Continue/u).click();

        await expect.element(wayOut).toBeVisible();

        const next = answerLine();

        await build(RIGHT_WORDS);
        await mainAction(/^Check/u).click();

        await expect.element(verdict().getByText("Correct!")).toBeVisible();
        expect(answerLine()).toBe(next);
      });
    },
  );
});
