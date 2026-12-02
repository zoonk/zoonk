import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { type LessonPlayerAdapters } from "../lesson/lesson-player-types";
import { buildLesson, localAdapters } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";

const RIGHT_OPTION = "Where the electron is most likely to be found";

function completeWithBelt(lesson: ReturnType<typeof buildLesson>) {
  const local = localAdapters(lesson);

  return vi.fn<LessonPlayerAdapters["completeLesson"]>(async (input) => {
    const outcome = await local.completeLesson(input);

    return outcome.status === "completed"
      ? {
          ...outcome,
          completion: {
            ...outcome.completion,
            ceremony: {
              beltStartBrainPower: null,
              earnedAt: new Date().toISOString(),
              id: "belt-orange",
              key: "orange",
              kind: "belt" as const,
              shownAt: null,
            },
          },
        }
      : outcome;
  });
}

async function finishLesson() {
  await page.getByRole("radio", { name: RIGHT_OPTION }).click();
  await page.getByRole("button", { name: /^Check/u }).click();
  await page.getByRole("button", { name: /^Continue/u }).click();
}

describe("a lesson's end", () => {
  it("is one screen with the way on when the lesson earned nothing else", async () => {
    const lesson = buildLesson([teachingStep("check")]);
    renderLessonPlayer({ lesson });

    await finishLesson();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
    await expect.element(page.getByRole("link", { name: /^Continue/u })).toBeVisible();
    expect(page.getByRole("button", { name: /^Continue/u }).query()).toBeNull();
  });

  it("gives a belt its own screen, focuses its title and goes back to the lesson's result", async () => {
    const lesson = buildLesson([teachingStep("check")]);

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { completeLesson: completeWithBelt(lesson) }),
      lesson,
    });

    await finishLesson();
    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();

    await page.getByRole("button", { name: /^Continue/u }).click();

    const belt = page.getByRole("heading", { name: "Orange belt!" });
    await expect.element(belt).toHaveFocus();
    await expect.element(page.getByRole("link", { name: /^Continue/u })).toBeVisible();

    await page.getByRole("button", { name: "Previous screen" }).click();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toHaveFocus();
    await expect.element(page.getByRole("button", { name: /^Continue/u })).toBeVisible();
  });
});
