import { challengeChartCaseFixture } from "@zoonk/testing/fixtures/challenge-chart-case";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { press } from "../_test-utils/activity-player";
import { atViewport } from "../_test-utils/browser-viewport";
import { onDevice } from "../_test-utils/device-media";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { contentStep } from "../preview/preview-steps";

const TEAM = { language: "en", members: [{ name: "Ana" }, { name: "Bruno" }] };

function renderChartCase() {
  renderLessonPlayer({
    challengeTeam: TEAM,
    lesson: buildLesson([contentStep("challenge", { content: challengeChartCaseFixture() })], {
      title: "Challenge: reading a scan",
    }),
  });
}

function topInLog(element: Element): number {
  const log = page.getByRole("log").element();
  return element.getBoundingClientRect().top - log.getBoundingClientRect().top;
}

describe("challenge charts", () => {
  it("keeps the chart where it was after the pick and brings the next chart's top into view", async () => {
    await onDevice({ reducedMotion: "reduce" }, () =>
      atViewport({ height: 640, width: 375 }, async () => {
        renderChartCase();
        await press("Enter");

        const first = page.getByRole("figure", { name: "Detector scan" });

        await expect.element(first).toBeVisible();

        const drawn = first.element();
        const top = topInLog(drawn);

        await page.getByRole("radio", { name: "Scan again in finer steps from B to D" }).click();
        await page.getByRole("button", { name: /^Confirm/u }).click();

        const next = page.getByRole("figure", { name: "Finer scan, B to D" });

        await expect.element(next).toBeVisible();

        expect(first.element()).toBe(drawn);
        expect(topInLog(drawn)).toBe(top);

        await expect
          .poll(() => next.element().getBoundingClientRect().top)
          .toBeGreaterThanOrEqual(0);

        await expect
          .poll(() => next.element().getBoundingClientRect().top)
          .toBeLessThan(window.innerHeight);
      }),
    );
  });
});
