import { tallyLessonRun } from "@zoonk/core/lesson-player/lesson-run";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { atViewport } from "../_test-utils/browser-viewport";
import { RIGHT_OPTION, WRONG_OPTION, answerAndContinue } from "../_test-utils/check-answers";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson, localAdapters } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";

describe("lesson score", () => {
  it.each([{ retryRight: false }, { retryRight: true }])(
    "counts the run's answers, with no bar left at the end, with retry right $retryRight",
    async ({ retryRight }) => {
      await atViewport({ height: 844, width: 390 }, async () => {
        const lesson = buildLesson([teachingStep("check")]);
        const local = localAdapters(lesson);
        const attempts: { isCorrect: boolean; stepId: string }[] = [];

        renderLessonPlayer({
          adapters: buildAdapters(lesson, {
            checkStep: async (input) => {
              const outcome = await local.checkStep(input);

              if (outcome.status === "checked") {
                attempts.push({ isCorrect: outcome.result.isCorrect, stepId: input.stepId });
              }

              return outcome;
            },
            completeLesson: async (input) => {
              const outcome = await local.completeLesson(input);
              const tally = tallyLessonRun({ attempts, steps: lesson.steps });

              expect(tally).toMatchObject({ correctCount: 0, incorrectCount: 1, isComplete: true });

              if (outcome.status !== "completed") {
                return outcome;
              }

              return {
                ...outcome,
                completion: {
                  ...outcome.completion,
                  correctCount: tally.correctCount,
                  incorrectCount: tally.incorrectCount,
                },
              };
            },
          }),
          lesson,
        });

        await answerAndContinue(WRONG_OPTION);
        await answerAndContinue(retryRight ? RIGHT_OPTION : WRONG_OPTION);

        await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();

        expect(document.querySelectorAll("[data-segment]")).toHaveLength(0);

        await expect
          .element(page.getByText(`${retryRight ? 1 : 0} of 2 right`, { exact: true }))
          .toBeVisible();
      });
    },
  );

  it("brings back a missed opener at the end and keeps it out of the score and the learner's place", async () => {
    const opener = teachingStep("check", { id: crypto.randomUUID() });
    const lesson = buildLesson([teachingStep("check")]);
    const local = localAdapters(buildLesson([opener, ...lesson.steps]));
    const updateLessonPlace = vi.fn(() => Promise.resolve({ status: "updated" as const }));

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { checkStep: vi.fn(local.checkStep), updateLessonPlace }),
      lesson,
      openers: [opener],
    });

    await answerAndContinue(WRONG_OPTION);
    await answerAndContinue(RIGHT_OPTION);
    await answerAndContinue(RIGHT_OPTION);

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
    await expect.element(page.getByText("1 of 1 right", { exact: true })).toBeVisible();

    const places = JSON.stringify(updateLessonPlace.mock.calls);

    expect(places).toContain(lesson.steps[0]?.id);
    expect(places).not.toContain(opener.id);
  });
});
