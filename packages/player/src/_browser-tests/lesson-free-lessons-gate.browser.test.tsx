import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { type LessonPlayerAdapters, type LessonStartOutcome } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";

function freeLessonsUsed(opensInMs: number): LessonStartOutcome {
  return {
    availableAt: new Date(Date.now() + opensInMs).toISOString(),
    period: "rolling30Days",
    reason: "limitReached",
    tier: "free",
    total: 25,
  };
}

describe("the free lessons gate", () => {
  it("offers only to start the lesson once its free lesson opens, and asks the server again", async () => {
    const lesson = buildLesson([teachingStep("check")]);

    const startLesson = vi
      .fn<LessonPlayerAdapters["startLesson"]>()
      .mockResolvedValueOnce(freeLessonsUsed(1500))
      .mockResolvedValue(freeLessonsUsed(MS_PER_DAY));

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { startLesson }),
      lesson,
      takeNavigationStart: () => true,
    });

    await expect
      .element(page.getByRole("heading", { name: "You've used your free lessons" }))
      .toBeVisible();

    expect(page.getByRole("button", { exact: true, name: "Start" }).query()).toBeNull();
    await expect.element(page.getByText(/of 25 left/u)).toBeVisible();
    expect(document.querySelector('[data-face="sleepy"]')).not.toBeNull();

    await expect
      .element(page.getByRole("heading", { name: "Your next free lesson is ready" }))
      .toBeVisible();

    expect(page.getByRole("link", { name: "Subscribe" }).query()).toBeNull();
    expect(page.getByText(/of 25 left/u).query()).toBeNull();
    expect(document.querySelector('[data-face="sleepy"]')).toBeNull();

    await page.getByRole("button", { exact: true, name: "Start" }).click();

    await expect.poll(() => startLesson.mock.calls).toHaveLength(2);

    await expect.element(page.getByText("more tomorrow", { exact: true })).toBeVisible();
  });

  it("closes a missing lesson without showing its progress or options", async () => {
    const lesson = buildLesson([teachingStep("check")]);
    const startLesson = vi.fn().mockResolvedValue({ reason: "notFound" });

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { startLesson }),
      lesson,
      takeNavigationStart: () => true,
    });

    await expect
      .element(page.getByRole("heading", { name: "This lesson isn't available" }))
      .toBeVisible();

    await expect.element(page.getByRole("link", { name: "Leave" })).toBeVisible();
    expect(page.getByRole("progressbar").query()).toBeNull();
    expect(page.getByRole("button", { name: "Screen options" }).query()).toBeNull();
  });
});
