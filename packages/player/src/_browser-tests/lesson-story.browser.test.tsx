import { StoryHostProvider } from "@zoonk/learn/session/story/story-host";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { type LessonPlayerAdapters } from "../lesson/lesson-player-types";
import { buildLesson, localAdapters } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";

const RIGHT_OPTION = "Where the electron is most likely to be found";

function completeWithMilestone(
  lesson: ReturnType<typeof buildLesson>,
  milestone: { key: string; kind: "belt" | "glasses" },
) {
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
              id: "story-milestone",
              shownAt: null,
              ...milestone,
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
      adapters: buildAdapters(lesson, {
        completeLesson: completeWithMilestone(lesson, { key: "orange", kind: "belt" }),
      }),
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

  it.each([false, true])(
    "keeps the glasses choice after a failed save (rejects: %s)",
    async (rejects) => {
      const lesson = buildLesson([teachingStep("check")]);

      const wearGlasses = vi.fn(() =>
        rejects ? Promise.reject(new Error("Offline")) : Promise.resolve(false),
      );

      renderLessonPlayer({
        adapters: buildAdapters(lesson, {
          completeLesson: completeWithMilestone(lesson, { key: "star", kind: "glasses" }),
        }),
        lesson,
        slots: {
          completionProviders: (story) => (
            <StoryHostProvider
              host={{
                certificatePath: () => "/certificate",
                markCertificateShown: vi.fn(),
                markMilestoneShown: vi.fn(),
                soundsEnabled: false,
                wearGlasses,
              }}
            >
              {story}
            </StoryHostProvider>
          ),
        },
      });

      await finishLesson();
      await page.getByRole("button", { name: /^Continue/u }).click();
      const wear = page.getByRole("button", { name: /^Wear them/u });
      await wear.click();

      await expect
        .element(page.getByRole("alert"))
        .toHaveTextContent("That didn't save. Try again.");

      await expect.element(wear).toBeEnabled();
      expect(wearGlasses).toHaveBeenCalledExactlyOnceWith("star");

      wearGlasses.mockResolvedValueOnce(true);
      await wear.click();

      await expect.element(page.getByRole("link", { name: /^Continue/u })).toBeVisible();
      await expect.element(page.getByText("Wearing them")).toBeVisible();

      await page.getByRole("button", { name: "Previous screen" }).click();
      await page.getByRole("button", { name: /^Continue/u }).click();

      await expect.element(page.getByText("Wearing them")).toBeVisible();
      await expect.element(page.getByRole("link", { name: /^Continue/u })).toBeVisible();
      expect(page.getByRole("button", { name: /^Not now/u }).query()).toBeNull();
      expect(page.getByRole("button", { name: /^Wear them/u }).query()).toBeNull();
    },
  );
});
