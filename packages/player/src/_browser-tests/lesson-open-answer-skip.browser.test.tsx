import { StudyBlockSkipContext } from "@zoonk/learn/session/study-block-skip-menu";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { verdictLine } from "../_test-utils/check-answers";
import { render } from "../_test-utils/render";
import {
  buildAdapters,
  lessonPlayerElement,
  renderLessonPlayer,
  runAnswer,
  startedRun,
} from "../_test-utils/render-lesson-player";
import {
  chooseScreenOption,
  closeScreenOptions,
  openScreenOptions,
} from "../_test-utils/screen-options";
import { shownText } from "../_test-utils/shown-text";
import { startTodayAtNoon } from "../_test-utils/today-at-noon";
import { CANT_WRITE_TODAY, isChosenToday, setChosenToday } from "../lesson/use-today-choice";
import { buildLesson, localAdapters } from "../preview/preview-lesson";
import { contentStep, teachingStep } from "../preview/preview-steps";
import { VisitChoicesProvider } from "../preview/visit-choices";

const SAMPLE_ANSWER =
  "Because we can't pin down where the electron is. The cloud maps where it's most likely to be.";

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

function writingSkippedNotice() {
  return page.getByRole("status").filter({ hasText: "Writing is off for today." });
}

const SKIP_WRITING = "Skip writing questions today";

describe("open answer skip", () => {
  beforeEach(startTodayAtNoon);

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

    await page.getByRole("menuitem", { exact: true, name: "Skip this lesson" }).click();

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
      .element(page.getByRole("button", { name: "I don’t know yet" }))
      .not.toBeInTheDocument();

    await openScreenOptions();

    await expect.element(page.getByRole("menuitem", { name: SKIP_WRITING })).toBeVisible();

    await closeScreenOptions();

    await page.getByRole("button", { name: "Explain first" }).click();

    await expect.element(shownText("A cloud, not a little ball")).toBeVisible();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("textbox")).toBeVisible();

    await page.getByRole("button", { name: "I don’t know yet" }).click();

    await expect.element(verdictLine("Here’s a good answer")).toBeVisible();
    await expect.element(verdictLine(SAMPLE_ANSWER)).toBeVisible();
    await expect.element(verdictLine("Not quite")).not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: /^Continue/u })).toHaveFocus();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("textbox")).toBeVisible();

    await page.getByRole("textbox").fill("An unfinished thought");
    await page.getByRole("button", { name: "I don’t know yet" }).click();

    await expect.element(verdictLine(SAMPLE_ANSWER)).toBeVisible();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
    await expect.element(page.getByText("1 of 1 right")).not.toBeInTheDocument();
    expect(adapters.checkStep).not.toHaveBeenCalled();

    expect(adapters.completeLesson).toHaveBeenCalledExactlyOnceWith({
      runId: expect.any(String),
      skippedWritingStepIds: [first.id, last.id],
    });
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

      await chooseScreenOption(SKIP_WRITING);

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
      await expect.element(shownText("A cloud, not a little ball")).toBeVisible();
      await expect.element(page.getByRole("textbox")).not.toBeInTheDocument();
    },
  );

  it("leaves a real lesson its writing after someone skipped it while trying one", async () => {
    const lesson = buildLesson([explanationStep(), teachingStep("explanation")]);

    const tried = render(
      <VisitChoicesProvider>{lessonPlayerElement({ lesson })}</VisitChoicesProvider>,
    );

    await chooseScreenOption(SKIP_WRITING);

    await expect.element(writingSkippedNotice()).toBeVisible();

    tried.unmount();
    renderLessonPlayer({ lesson });

    await expect.element(page.getByRole("textbox")).toBeVisible();
  });

  it("puts the writing back with Turn back on, for this lesson and the rest of today", async () => {
    const writing = explanationStep();
    const lesson = buildLesson([teachingStep("explanation"), writing, teachingStep("summary")]);
    const earlier = renderLessonPlayer({ lesson: buildLesson([explanationStep()]) });

    await chooseScreenOption(SKIP_WRITING);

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

    await expect.element(shownText("A cloud, not a little ball")).toBeVisible();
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
    await chooseScreenOption(SKIP_WRITING);

    await expect.element(page.getByRole("textbox", { name: question })).toBeVisible();
    await expect.element(page.getByRole("button", { name: /^Check/u })).toBeDisabled();
    await expect.element(page.getByText("In your own words")).not.toBeInTheDocument();

    await expect
      .element(page.getByRole("button", { name: "I don’t know yet" }))
      .not.toBeInTheDocument();

    await openScreenOptions();

    await expect
      .element(page.getByRole("menuitem", { name: SKIP_WRITING }))
      .not.toBeInTheDocument();
  });
});
