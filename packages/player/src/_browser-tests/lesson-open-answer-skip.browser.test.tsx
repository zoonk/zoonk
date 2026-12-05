import { StudyBlockSkipContext } from "@zoonk/learn/session/study-block-skip-menu";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "../_test-utils/render";
import {
  buildAdapters,
  lessonPlayerElement,
  renderLessonPlayer,
  runAnswer,
  startedRun,
} from "../_test-utils/render-lesson-player";
import { CANT_WRITE_TODAY, isChosenToday, setChosenToday } from "../lesson/use-today-choice";
import { buildLesson, localAdapters } from "../preview/preview-lesson";
import { contentStep, teachingStep } from "../preview/preview-steps";

const SAMPLE_ANSWER =
  "Because we can't pin down where the electron is. The cloud maps where it's most likely to be.";

const LONG_SAMPLE_ANSWER =
  "Because we can't pin down where the electron is at any moment. The cloud maps every place it could be, darker where it's most likely to be found.";

function explanationStep(sampleAnswer = SAMPLE_ANSWER) {
  return contentStep("typedAnswer", {
    content: {
      ...playableStepContent.typedAnswer,
      acceptedAnswers: [],
      question: "In one or two sentences, say why the electron is drawn as a cloud.",
      sampleAnswer,
    },
  });
}

function verdict(text: string) {
  return page.getByRole("status").filter({ hasText: text });
}

function writingSkippedNotice() {
  return page.getByRole("status").filter({ hasText: "Writing is off for today." });
}

const SKIP_WRITING = "Skip writing questions today";

async function openScreenOptions() {
  await page.getByRole("button", { name: "Screen options" }).click();

  await expect.element(page.getByRole("menu")).toBeVisible();
}

async function closeScreenOptions() {
  await userEvent.keyboard("{Escape}");

  await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
}

async function skipWritingToday() {
  await openScreenOptions();
  await page.getByRole("menuitem", { name: SKIP_WRITING }).click();
}

describe("open answer skip", () => {
  it("keeps the activity skip separate from skipping writing questions", async () => {
    const lesson = buildLesson([explanationStep()]);
    const adapters = buildAdapters(lesson);
    const skip = vi.fn(() => Promise.resolve());

    render(
      <StudyBlockSkipContext value={{ noun: "lesson", skip }}>
        {lessonPlayerElement({ adapters, lesson })}
      </StudyBlockSkipContext>,
    );

    await openScreenOptions();

    await expect
      .element(page.getByRole("menuitem", { exact: true, name: SKIP_WRITING }))
      .toBeVisible();

    await page.getByRole("menuitem", { exact: true, name: "Skip this lesson for today" }).click();

    expect(skip).toHaveBeenCalledOnce();
    expect(adapters.completeLesson).not.toHaveBeenCalled();
    await expect.element(page.getByRole("textbox")).toBeVisible();
  });

  it("explains first while the explanation is ahead, then shows a good answer without grading", async () => {
    const first = explanationStep();
    const last = explanationStep();
    const lesson = buildLesson([first, teachingStep("explanation"), last]);
    const local = localAdapters(lesson);

    const adapters = buildAdapters(lesson, {
      completeLesson: vi.fn(async (input) => {
        const result = await local.completeLesson(input);

        return result.status === "completed"
          ? { ...result, completion: { ...result.completion, correctCount: 0 } }
          : result;
      }),
    });

    renderLessonPlayer({ adapters, lesson });

    await expect.element(page.getByText("In your own words")).toBeVisible();
    await expect.element(page.getByRole("button", { name: /^Check/u })).toBeDisabled();

    await expect
      .element(page.getByRole("button", { name: "I don't know yet" }))
      .not.toBeInTheDocument();

    await openScreenOptions();

    await expect.element(page.getByRole("menuitem", { name: SKIP_WRITING })).toBeVisible();

    await closeScreenOptions();

    await page.getByRole("button", { name: "Explain first" }).click();

    await expect.element(page.getByText("A cloud, not a little ball")).toBeVisible();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("textbox")).toBeVisible();

    await page.getByRole("button", { name: "I don't know yet" }).click();

    await expect.element(verdict("Here's a good answer")).toBeVisible();
    await expect.element(verdict(SAMPLE_ANSWER)).toBeVisible();
    await expect.element(verdict("Not quite")).not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: /^Continue/u })).toHaveFocus();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("textbox")).toBeVisible();

    await page.getByRole("textbox").fill("An unfinished thought");
    await page.getByRole("button", { name: "I don't know yet" }).click();

    await expect.element(verdict(SAMPLE_ANSWER)).toBeVisible();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
    await expect.element(page.getByText("1 of 1 right")).not.toBeInTheDocument();
    expect(adapters.checkStep).not.toHaveBeenCalled();

    expect(adapters.completeLesson).toHaveBeenCalledExactlyOnceWith({
      runId: expect.any(String),
      skippedWritingStepIds: [first.id, last.id],
    });
  });

  it("opens a good answer too long for the bar in Explain", async () => {
    renderLessonPlayer({ lesson: buildLesson([explanationStep(LONG_SAMPLE_ANSWER)]) });

    await page.getByRole("button", { name: "I don't know yet" }).click();

    await expect.element(verdict("Here's a good answer")).toBeVisible();

    await verdict("Here's a good answer").getByRole("button", { name: "Explain" }).click();

    await expect
      .element(page.getByRole("region", { name: "Explain" }).getByText(LONG_SAMPLE_ANSWER))
      .toBeVisible();
  });

  it.each([
    { kind: "a lesson", overrides: {} },
    { kind: "a language lesson", overrides: { language: "pt", targetLanguage: "en" } },
  ] as const)(
    "leaves the writing out of $kind with Skip writing questions today, unchecked, and of every lesson today",
    async ({ overrides }) => {
      const first = explanationStep();
      const second = explanationStep();

      const lesson = buildLesson(
        [first, teachingStep("explanation"), second, teachingStep("summary")],
        overrides,
      );

      const adapters = buildAdapters(lesson);
      const { unmount } = renderLessonPlayer({ adapters, lesson });

      await expect.element(page.getByRole("textbox")).toBeVisible();

      await skipWritingToday();

      await expect.element(page.getByRole("textbox")).not.toBeInTheDocument();

      await expect.element(writingSkippedNotice()).toBeVisible();
      await expect.element(page.getByRole("button", { name: "Turn back on" })).toBeVisible();
      await expect.element(page.getByRole("button", { name: /^Continue/u })).toHaveFocus();

      await page.getByRole("button", { name: /^Continue/u }).click();

      await expect.element(page.getByRole("heading", { name: "Summary" })).toBeVisible();
      await expect.element(writingSkippedNotice()).not.toBeInTheDocument();

      await page.getByRole("button", { name: /^Continue/u }).click();

      await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
      expect(adapters.checkStep).not.toHaveBeenCalled();

      expect(adapters.completeLesson).toHaveBeenCalledExactlyOnceWith({
        runId: expect.any(String),
        skippedWritingStepIds: [first.id, second.id],
      });

      unmount();
      renderLessonPlayer({ lesson });

      await expect.element(writingSkippedNotice()).toBeVisible();
      await expect.element(page.getByText("A cloud, not a little ball")).toBeVisible();
      await expect.element(page.getByRole("textbox")).not.toBeInTheDocument();
    },
  );

  it("puts the writing back with Turn back on, for this lesson and the rest of today", async () => {
    const writing = explanationStep();
    const lesson = buildLesson([teachingStep("explanation"), writing, teachingStep("summary")]);
    const earlier = renderLessonPlayer({ lesson: buildLesson([explanationStep()]) });

    await skipWritingToday();

    await expect.poll(() => isChosenToday(CANT_WRITE_TODAY)).toBe(true);

    earlier.unmount();

    const { unmount } = renderLessonPlayer({ lesson });

    await expect.element(writingSkippedNotice()).toBeVisible();

    await page.getByRole("button", { name: "Turn back on" }).click();

    await expect.element(writingSkippedNotice()).not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: /^Continue/u })).toHaveFocus();
    expect(isChosenToday(CANT_WRITE_TODAY)).toBe(false);

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("textbox")).toBeVisible();

    unmount();
    renderLessonPlayer({ lesson: buildLesson([writing]) });

    await expect.element(page.getByRole("textbox")).toBeVisible();
    await expect.element(writingSkippedNotice()).not.toBeInTheDocument();
  });

  it("keeps Turn back on after run start reconciles progress newer than the page", async () => {
    const quiz = teachingStep("check");
    const writing = explanationStep();

    const lesson = buildLesson([
      quiz,
      writing,
      teachingStep("explanation"),
      teachingStep("summary"),
    ]);

    const adapters = buildAdapters(lesson, {
      startLesson: () => Promise.resolve(startedRun({ answers: [runAnswer({ stepId: quiz.id })] })),
    });

    setChosenToday(CANT_WRITE_TODAY, true);
    renderLessonPlayer({ adapters, lesson, takeNavigationStart: () => true });

    await expect.element(page.getByText("A cloud, not a little ball")).toBeVisible();
    await expect.element(writingSkippedNotice()).toBeVisible();

    await page.getByRole("button", { name: "Turn back on" }).click();

    await expect.element(page.getByRole("textbox")).toBeVisible();
    await expect.element(writingSkippedNotice()).not.toBeInTheDocument();
    expect(isChosenToday(CANT_WRITE_TODAY)).toBe(false);
  });

  it("asks for writing again the next day", async () => {
    localStorage.setItem(CANT_WRITE_TODAY, "2000-1-1");
    renderLessonPlayer({ lesson: buildLesson([explanationStep(), teachingStep("summary")]) });

    await expect.element(page.getByRole("textbox")).toBeVisible();
    await expect.element(writingSkippedNotice()).not.toBeInTheDocument();
  });

  it("names only an explanation as one in your own words, not a short exact answer", async () => {
    const lesson = buildLesson([
      contentStep("typedAnswer", {
        content: {
          ...playableStepContent.typedAnswer,
          acceptedAnswers: ["3 × 10⁸ m/s"],
          question:
            "Light travels about 300,000,000 meters per second. Write it in scientific notation.",
        },
      }),
      explanationStep(),
    ]);

    renderLessonPlayer({ lesson });

    await expect.element(page.getByRole("textbox", { name: /scientific notation/u })).toBeVisible();
    await expect.element(page.getByText("In your own words")).not.toBeInTheDocument();

    await page.getByRole("button", { name: "I don't know yet" }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("textbox", { name: /drawn as a cloud/u })).toBeVisible();
    await expect.element(page.getByText("In your own words")).toBeVisible();
  });

  it("keeps a number question, with no way to skip it, when the rest of the writing is left out", async () => {
    const question = "How many electrons does a hydrogen atom have?";

    const lesson = buildLesson([
      explanationStep(),
      contentStep("typedAnswer", {
        content: { ...playableStepContent.typedAnswer, acceptedAnswers: ["1"], question },
      }),
      teachingStep("summary"),
    ]);

    renderLessonPlayer({ lesson });
    await skipWritingToday();

    await expect.element(page.getByRole("textbox", { name: question })).toBeVisible();
    await expect.element(page.getByRole("button", { name: /^Check/u })).toBeDisabled();
    await expect.element(page.getByText("In your own words")).not.toBeInTheDocument();

    await expect
      .element(page.getByRole("button", { name: "I don't know yet" }))
      .not.toBeInTheDocument();

    await openScreenOptions();

    await expect
      .element(page.getByRole("menuitem", { name: SKIP_WRITING }))
      .not.toBeInTheDocument();
  });
});
