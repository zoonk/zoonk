import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { press } from "../_test-utils/activity-player";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";

const screensArrive = vi.hoisted(() => Promise.withResolvers<null>());

vi.mock(import("@zoonk/learn/session/story/load-story-screens"), async (importOriginal) => {
  const { storyScreens } = await importOriginal();
  const { createOnDemand } = await import("@zoonk/ui/lib/on-demand");

  return {
    storyScreens: createOnDemand(async () => {
      await screensArrive.promise;
      const screens = await storyScreens.load();

      if (!screens) {
        throw new Error("The story's screens didn't load");
      }

      return screens;
    }),
  };
});

describe("a story whose screens arrive after it opens", () => {
  it("moves a keyboard learner to the screen's title once it draws", async () => {
    renderLessonPlayer({ lesson: buildLesson([teachingStep("check")]) });

    await press("2");
    await press("Enter");
    await press("Enter");

    const title = page.getByRole("heading", { name: "Lesson complete" });

    await expect.element(page.getByRole("link", { name: /^Continue/u })).toBeVisible();
    await expect.element(title).not.toBeInTheDocument();

    screensArrive.resolve(null);

    await expect.element(title).toHaveFocus();
  });
});
