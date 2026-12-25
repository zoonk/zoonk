import { StoryHostProvider } from "@zoonk/learn/session/story/story-host";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { answerRightAndContinue } from "../_test-utils/check-answers";
import {
  buildAdapters,
  completeWithMilestone,
  renderLessonPlayer,
} from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";

describe("a lesson's end", () => {
  it("gives a belt its own screen, focuses its title and goes back to the lesson's result", async () => {
    const lesson = buildLesson([teachingStep("check")]);

    renderLessonPlayer({
      adapters: buildAdapters(lesson, {
        completeLesson: completeWithMilestone(lesson, { key: "orange", kind: "belt" }),
      }),
      lesson,
    });

    await answerRightAndContinue();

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

      await answerRightAndContinue();
      await page.getByRole("button", { name: /^Continue/u }).click();
      const wear = page.getByRole("button", { name: /^Wear them/u });
      await wear.click();

      await expect
        .element(page.getByRole("alert"))
        .toHaveTextContent("That didn’t save. Try again.");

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
