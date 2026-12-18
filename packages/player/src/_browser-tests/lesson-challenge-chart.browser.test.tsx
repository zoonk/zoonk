import { challengeChartCaseFixture } from "@zoonk/testing/fixtures/challenge-chart-case";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { press } from "../_test-utils/activity-player";
import { atViewport } from "../_test-utils/browser-viewport";
import { onDevice } from "../_test-utils/device-media";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { LESSON_CONTENT_ID } from "../lesson/_utils/lesson-focus";
import { buildLesson } from "../preview/preview-lesson";
import { contentStep } from "../preview/preview-steps";

const TEAM = { language: "en", members: [{ name: "Ana" }, { name: "Bruno" }] };

function scrolled() {
  return document.querySelector(`#${LESSON_CONTENT_ID}`)?.scrollTop ?? 0;
}

describe("challenge charts", () => {
  it("opens each screen of a case from its top, the next decision's chart in view", async () => {
    await onDevice({ reducedMotion: "reduce" }, () =>
      atViewport({ height: 640, width: 375 }, async () => {
        renderLessonPlayer({
          challengeTeam: TEAM,
          lesson: buildLesson([contentStep("challenge", { content: challengeChartCaseFixture() })]),
        });

        await press("Enter");

        await expect.element(page.getByRole("figure", { name: "Detector scan" })).toBeVisible();

        const option = page.getByRole("radio", { name: "Scan again in finer steps from B to D" });

        await option.click();

        await expect.poll(scrolled).toBeGreaterThan(0);

        await page.getByRole("button", { exact: true, name: "Check" }).click();

        await expect
          .element(page.getByText("Done. Here's the finer scan between B and D."))
          .toBeInViewport();

        expect(scrolled()).toBe(0);

        await page.getByRole("button", { exact: true, name: "Continue" }).click();

        await expect
          .element(page.getByRole("figure", { name: "Finer scan, B to D" }))
          .toBeInViewport();
      }),
    );
  });
});
