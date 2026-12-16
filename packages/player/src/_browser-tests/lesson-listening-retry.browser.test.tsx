import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { atViewport } from "../_test-utils/browser-viewport";
import {
  buildAdapters,
  renderLessonPlayer,
  runAnswer,
  startedRun,
} from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { languageStep, spokenSentenceStep } from "../preview/preview-steps";

const bank = page.getByRole("group", { name: "Word bank" });
const placed = page.getByRole("group", { name: "Your answer" });
const check = page.getByRole("button", { name: /^Check/u });
const again = page.getByRole("button", { name: /^Try again/u });

describe("a spoken question answered by listening", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("asks the question first, under it only the listening way out, and keeps the bank still as the answer grows", async () => {
    await atViewport({ height: 844, width: 390 }, async () => {
      vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
      const listening = languageStep("listening", {}, { sound: true }).exercise;
      const step = { ...spokenSentenceStep(), listening };
      const lesson = buildLesson([step], { language: "pt", targetLanguage: "en" });
      const adapters = buildAdapters(lesson, { gradeSpokenAnswer: vi.fn() });
      renderLessonPlayer({ adapters, lesson });
      await page.getByRole("button", { name: "I can’t talk now" }).click();

      const question = page.getByText("What do you hear?");
      const cantListen = page.getByRole("button", { name: "I can’t listen now" });

      await expect.element(cantListen).toBeVisible();

      expect(question.element().getBoundingClientRect().bottom).toBeLessThan(
        cantListen.element().getBoundingClientRect().top,
      );

      await expect
        .element(page.getByRole("button", { name: "I can talk now" }))
        .not.toBeInTheDocument();

      const start = bank.element().getBoundingClientRect();

      for (const name of [/^é$/iu, /^o$/iu, /^aluguel$/iu, /^quanto$/iu]) {
        // oxlint-disable-next-line no-await-in-loop -- A tap must leave the next word in reach.
        await bank.getByRole("button", { name }).click();

        expect(bank.element().getBoundingClientRect().top).toBe(start.top);
      }
    });
  });

  it("gives back the single moved tile once and keeps the ordered raw words on both checks", async () => {
    const step = spokenSentenceStep();
    const lesson = buildLesson([step], { language: "pt", targetLanguage: "en" });
    const adapters = buildAdapters(lesson, { gradeSpokenAnswer: vi.fn() });
    renderLessonPlayer({ adapters, lesson });
    await page.getByRole("button", { name: "I can’t talk now" }).click();

    for (const name of [/^é$/iu, /^o$/iu, /^aluguel\??$/iu, /^quanto$/iu]) {
      // oxlint-disable-next-line no-await-in-loop -- The learner builds a sentence in this order.
      await bank.getByRole("button", { name }).click();
    }

    await check.click();

    await expect.element(again).toBeVisible();

    await expect
      .element(placed.getByRole("button", { name: /^quanto\. Incorrect\.$/iu }))
      .toBeEnabled();

    expect(placed.getByRole("button", { name: /\. Correct\.$/u }).elements()).toHaveLength(3);

    await again.click();
    await check.click();

    await expect.element(page.getByRole("button", { name: /^Continue/u })).toBeVisible();
    await expect.poll(() => vi.mocked(adapters.checkStep).mock.calls.length).toBe(2);

    expect(
      vi.mocked(adapters.checkStep).mock.calls.map(([attempt]) => attempt.answer),
    ).toStrictEqual(
      Array.from({ length: 2 }, () => ({
        arrangedWords: ["é", "o", "aluguel?", "Quanto"],
        kind: "listening",
      })),
    );
  });

  it("restores the first counted miss after a disputed take, even on a device set to speak", async () => {
    const step = spokenSentenceStep();
    const lesson = buildLesson([step], { language: "pt", targetLanguage: "en" });
    const answer = { arrangedWords: ["é", "o", "aluguel?", "Quanto"], kind: "listening" as const };
    const spoken = runAnswer({ answerText: "How much", isCorrect: false, stepId: step.id });

    const resume = [
      { ...spoken, result: { ...spoken.result, disputed: true } },
      runAnswer({ answer, isCorrect: false, stepId: step.id }),
    ];

    const adapters = buildAdapters(lesson, {
      gradeSpokenAnswer: vi.fn(),
      startLesson: async () => startedRun({ answers: resume }),
    });

    renderLessonPlayer({ adapters, lesson, resume });

    await expect.element(again).toBeVisible();

    await again.click();

    for (const tile of placed.getByRole("button").elements()) {
      // oxlint-disable-next-line no-await-in-loop -- Each removal changes the remaining order.
      await page.elementLocator(tile).click();
    }

    await bank.getByRole("button", { name: "quanto" }).click();
    await check.click();

    await expect.element(page.getByRole("button", { name: /^Continue/u })).toBeVisible();
  });

  it("shows the sentence and retries a failed clip, but keeps a browser's autoplay block quiet", async () => {
    const play = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockRejectedValue(new DOMException("Blocked", "NotAllowedError"));

    const step = languageStep("listening", {}, { sound: true });
    renderLessonPlayer({ lesson: buildLesson([step]) });

    await expect.poll(() => play.mock.calls.length).toBeGreaterThan(0);

    const prompt = page.getByText("How much is the rent?");

    await expect.element(prompt).not.toBeInTheDocument();

    play.mockRejectedValue(new DOMException("Unavailable", "NotSupportedError"));
    await page.getByRole("button", { name: "Play slowly" }).click();

    await expect.element(prompt).toBeVisible();

    play.mockResolvedValue();
    await page.getByText("Play again", { exact: true }).click();

    await expect.element(prompt).not.toBeInTheDocument();
  });
});
