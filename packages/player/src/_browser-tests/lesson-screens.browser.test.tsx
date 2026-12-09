import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { atViewport } from "../_test-utils/browser-viewport";
import {
  buildAdapters,
  renderLessonPlayer,
  runAnswer,
  startedRun,
} from "../_test-utils/render-lesson-player";
import { type ExampleLine, type LessonPlayerAdapters } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { explanationStep, teachingStep } from "../preview/preview-steps";

const PHONE = { height: 844, width: 390 };
const RIGHT_OPTION = "Where the electron is most likely to be found";

function verdict(text: string) {
  return page.getByRole("status").filter({ hasText: text });
}

async function answerRight() {
  await page.getByRole("radio", { name: RIGHT_OPTION }).click();
  await page.getByRole("button", { name: /^Check/u }).click();
  await page.getByRole("button", { name: /^Continue/u }).click();
}

async function continueFromMap() {
  await expect.element(page.getByRole("heading", { name: "Lesson map" })).toBeVisible();

  await page.getByRole("button", { name: /^Continue/u }).click();
}

describe("lesson screens", () => {
  it("closes the lesson map when a lesson that couldn't save goes back to a screen", async () => {
    await atViewport(PHONE, async () => {
      const lesson = buildLesson([teachingStep("check"), teachingStep("check")], {
        summary: { ideas: [{ text: "Electrons live in clouds." }], shape: "hub" },
      });

      const runId = crypto.randomUUID();
      const saving = Promise.withResolvers<{ status: "incomplete" }>();

      const startLesson = vi
        .fn<LessonPlayerAdapters["startLesson"]>()
        .mockResolvedValueOnce(startedRun({ runId }))
        .mockResolvedValue(
          startedRun({ answers: [runAnswer({ stepId: lesson.steps[0]?.id ?? "" })], runId }),
        );

      const completeLesson = vi
        .fn<LessonPlayerAdapters["completeLesson"]>()
        .mockReturnValueOnce(saving.promise)
        .mockImplementation(buildAdapters(lesson).completeLesson);

      renderLessonPlayer({
        adapters: buildAdapters(lesson, { completeLesson, startLesson }),
        lesson,
      });

      await answerRight();
      await answerRight();
      await continueFromMap();

      await page.getByRole("button", { name: "Screen options" }).click();
      await page.getByRole("menuitem", { name: "Lesson map" }).click();

      const summary = page.getByRole("dialog", { name: "Lesson map" });

      await expect.element(summary).toBeVisible();

      saving.resolve({ status: "incomplete" });

      await expect
        .element(
          page.getByText("Your answer here didn't save. Answer it again to finish the lesson."),
        )
        .toBeVisible();

      await expect.element(summary).not.toBeInTheDocument();
    });
  });

  it("offers to explain a written answer checked as wrong", async () => {
    const lesson = buildLesson([teachingStep("typedAnswer"), teachingStep("summary")]);
    const [step] = lesson.steps;

    const checkStep = vi.fn<LessonPlayerAdapters["checkStep"]>(() =>
      Promise.resolve({
        result: {
          checked: true,
          correctAnswer: "Because it maps chances.",
          corrections: [],
          expected: null,
          feedback: null,
          isCorrect: false,
          keyPoints: null,
          savedMistake: false,
          score: 0,
          spelling: null,
        },
        status: "checked" as const,
      }),
    );

    const explainAnswer = vi.fn<NonNullable<LessonPlayerAdapters["explainAnswer"]>>(() =>
      Promise.resolve({ explanation: "A cloud maps chances, not a path.", status: "explained" }),
    );

    renderLessonPlayer({ adapters: buildAdapters(lesson, { checkStep, explainAnswer }), lesson });

    await page
      .getByRole("textbox", { name: "In your own words: why is the electron drawn as a cloud?" })
      .fill("It's the path it takes");

    await page.getByRole("button", { name: /^Check/u }).click();
    await page.getByRole("button", { name: "Explain" }).click();
    await page.getByRole("button", { name: "Explain my answer" }).click();

    await expect.element(page.getByText("A cloud maps chances, not a path.")).toBeVisible();

    expect(explainAnswer).toHaveBeenCalledWith({
      answer: "It's the path it takes",
      stepId: step?.id,
    });
  });

  it("shows a written answer nothing checked next to the sample answer, without calling it wrong", async () => {
    const lesson = buildLesson([teachingStep("typedAnswer"), teachingStep("summary")]);
    const explainAnswer = vi.fn<NonNullable<LessonPlayerAdapters["explainAnswer"]>>();

    const checkStep = vi.fn<LessonPlayerAdapters["checkStep"]>(() =>
      Promise.resolve({
        result: {
          checked: false,
          correctAnswer: "Because it maps chances.",
          corrections: [],
          expected: null,
          feedback: null,
          isCorrect: false,
          keyPoints: null,
          savedMistake: false,
          score: null,
          spelling: null,
        },
        status: "checked" as const,
      }),
    );

    renderLessonPlayer({ adapters: buildAdapters(lesson, { checkStep, explainAnswer }), lesson });

    await page
      .getByRole("textbox", { name: "In your own words: why is the electron drawn as a cloud?" })
      .fill("It's where it probably is");

    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(verdict("Not checked this time")).toBeVisible();

    await expect
      .element(page.getByRole("button", { name: "Explain my answer" }))
      .not.toBeInTheDocument();

    await expect
      .element(page.getByRole("status").getByText("Because it maps chances."))
      .toBeVisible();

    await expect.element(verdict("Not quite")).not.toBeInTheDocument();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Summary" })).toBeVisible();
  });

  it("writes the lesson's personal examples in the background from the learner's first action", async () => {
    const intro = explanationStep({ text: "A percent is a part of a hundred.", title: "Percents" });

    const discount = explanationStep({
      exampleLineSlot: { idea: "A discount on something the learner buys." },
      text: "A 25% discount takes a quarter off the price.",
      title: "Discounts",
    });

    const interest = explanationStep({
      exampleLineSlot: { idea: "Interest on an installment plan the learner pays." },
      text: "Paying in installments with interest costs more than paying the price at once.",
      title: "Interest",
    });

    const lesson = buildLesson([intro, discount, interest]);
    const line = "At the pharmacy where you work, 25% off a $40 kit saves $10.";
    const writing = Promise.withResolvers<ExampleLine | null>();
    const lessonLines = { written: false };

    const getExampleLine = vi.fn<NonNullable<LessonPlayerAdapters["getExampleLine"]>>(
      ({ stepId }) =>
        Promise.resolve({ line: lessonLines.written && stepId === discount.id ? line : null }),
    );

    const requestExampleLine = vi.fn<NonNullable<LessonPlayerAdapters["requestExampleLine"]>>(
      () => writing.promise,
    );

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { getExampleLine, requestExampleLine }),
      lesson,
    });

    await expect.element(page.getByText("Percents", { exact: true })).toBeVisible();
    expect(requestExampleLine).not.toHaveBeenCalled();

    await page.getByRole("button", { name: /^Continue/u }).click();

    const example = page.getByRole("complementary", { name: "Your example" });

    await expect.element(page.getByText("Discounts", { exact: true })).toBeVisible();
    expect(requestExampleLine).toHaveBeenCalledExactlyOnceWith({ stepId: discount.id });
    await expect.element(page.getByRole("button", { name: /example/iu })).not.toBeInTheDocument();
    await expect.element(example).not.toBeInTheDocument();

    lessonLines.written = true;
    writing.resolve({ line });

    await expect.element(example).toHaveTextContent(line);

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByText("Interest", { exact: true })).toBeVisible();

    await vi.waitFor(() => expect(getExampleLine).toHaveBeenCalledWith({ stepId: interest.id }));

    await expect.element(example).not.toBeInTheDocument();
    expect(requestExampleLine).toHaveBeenCalledOnce();
  });

  it("shows the everyday example to a learner with none of their own, and their own in its place", async () => {
    const intro = explanationStep({ text: "A percent is a part of a hundred.", title: "Percents" });

    const everydayLine = "Cut a pizza in four, and a 25% discount is one slice you keep.";

    const discount = explanationStep({
      exampleLineSlot: { line: everydayLine },
      text: "A 25% discount takes a quarter off the price.",
      title: "Discounts",
    });

    const interest = explanationStep({
      exampleLineSlot: { line: "Renting a bike for longer costs more, even though it's one bike." },
      text: "Paying in installments with interest costs more than paying the price at once.",
      title: "Interest",
    });

    const lesson = buildLesson([intro, discount, interest]);
    const ownLine = "Your guitar paid in ten installments costs more than paid at once.";
    const written = Promise.withResolvers<ExampleLine | null>();
    const lessonLines = { written: false };

    const getExampleLine = vi.fn<NonNullable<LessonPlayerAdapters["getExampleLine"]>>(
      ({ stepId }) =>
        Promise.resolve({
          line: lessonLines.written
            ? { [discount.id]: "Too late.", [interest.id]: ownLine }[stepId]!
            : null,
        }),
    );

    renderLessonPlayer({
      adapters: buildAdapters(lesson, {
        getExampleLine,
        requestExampleLine: () => written.promise,
      }),
      lesson,
    });

    await page.getByRole("button", { name: /^Continue/u }).click();

    const everyday = page.getByRole("complementary", { name: "Everyday example" });

    await expect.element(everyday).toHaveTextContent(everydayLine);

    getExampleLine.mockClear();
    lessonLines.written = true;
    written.resolve({ line: "Too late." });

    await vi.waitFor(() => expect(getExampleLine).toHaveBeenCalledTimes(2));

    await expect.element(everyday).toHaveTextContent(everydayLine);

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect
      .element(page.getByRole("complementary", { name: "Your example" }))
      .toHaveTextContent(ownLine);

    await expect.element(everyday).not.toBeInTheDocument();
  });

  it("drops an example of their own that the learner's memory no longer supports", async () => {
    const everydayLine = "Cut a pizza in four, and a 25% discount is one slice you keep.";
    const intro = explanationStep({ text: "A percent is a part of a hundred.", title: "Percents" });
    const middle = explanationStep({ text: "A quarter is 25%.", title: "Quarters" });

    const discount = explanationStep({
      exampleLineSlot: { line: everydayLine },
      text: "A 25% discount takes a quarter off the price.",
      title: "Discounts",
    });

    const lesson = buildLesson([intro, middle, discount]);

    const memory = { erased: false };
    const readAfterErasing = vi.fn();

    const getExampleLine: LessonPlayerAdapters["getExampleLine"] = () => {
      if (memory.erased) {
        readAfterErasing();
      }

      return Promise.resolve({
        line: memory.erased ? null : "At the pharmacy where you work, 25% off saves $10.",
      });
    };

    renderLessonPlayer({
      adapters: buildAdapters(lesson, {
        getExampleLine,
        requestExampleLine: () => {
          memory.erased = true;
          return Promise.resolve({ line: null });
        },
      }),
      lesson,
    });

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByText("Quarters", { exact: true })).toBeVisible();

    await vi.waitFor(() => expect(readAfterErasing).toHaveBeenCalledWith());

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect
      .element(page.getByRole("complementary", { name: "Everyday example" }))
      .toHaveTextContent(everydayLine);
  });

  it("shows nothing when the background write doesn't go through, without asking again", async () => {
    const intro = explanationStep({ text: "A percent is a part of a hundred.", title: "Percents" });

    const discount = explanationStep({
      exampleLineSlot: { idea: "A discount." },
      text: "A discount lowers the price.",
      title: "Discounts",
    });

    const lesson = buildLesson([intro, discount]);

    const write = { settled: false };
    const readAfterWrite = vi.fn();

    const getExampleLine = vi.fn<NonNullable<LessonPlayerAdapters["getExampleLine"]>>(() => {
      if (write.settled) {
        readAfterWrite();
      }

      return Promise.resolve({ line: null });
    });

    const requestExampleLine = vi.fn<NonNullable<LessonPlayerAdapters["requestExampleLine"]>>(
      () => {
        write.settled = true;
        return Promise.resolve(null);
      },
    );

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { getExampleLine, requestExampleLine }),
      lesson,
    });

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByText("A discount lowers the price.")).toBeVisible();

    await vi.waitFor(() => expect(readAfterWrite).toHaveBeenCalledWith());

    await expect.element(page.getByRole("button", { name: /example/iu })).not.toBeInTheDocument();

    await expect
      .element(page.getByRole("complementary", { name: "Your example" }))
      .not.toBeInTheDocument();

    await page.getByRole("button", { name: /^Continue/u }).click();

    expect(requestExampleLine).toHaveBeenCalledOnce();
  });
});
