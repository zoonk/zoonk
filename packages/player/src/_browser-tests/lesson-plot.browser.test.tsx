import { type PlotVisual } from "@zoonk/core/library/steps/contract/step-contract";
import { DETECTOR_SCAN_PLOT } from "@zoonk/testing/fixtures/plot-visuals";
import { describe, expect, it } from "vitest";
import { type Locator, page } from "vitest/browser";
import { expectAccessibleScreen } from "../_test-utils/accessibility";
import { atViewport } from "../_test-utils/browser-viewport";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";

const NARROW_PHONE = { height: 640, width: 320 };

function check(visual: PlotVisual) {
  const base = teachingStep("check");
  return { ...base, content: { ...base.content, visual } };
}

function drawnTexts(chart: Locator) {
  return [...chart.element().querySelectorAll("svg text")].map((text) => ({
    box: text.getBoundingClientRect(),
    label: text.textContent,
  }));
}

function crowdedTexts(chart: Locator): string[] {
  const card = chart.element().getBoundingClientRect();
  const texts = drawnTexts(chart);

  const outside = texts
    .filter(({ box }) => box.left < card.left || box.right > card.right)
    .map(({ label }) => `${label ?? ""} is outside the card`);

  const overlapping = texts.flatMap((a, index) =>
    texts
      .slice(index + 1)
      .filter(
        (b) =>
          a.box.left < b.box.right &&
          b.box.left < a.box.right &&
          a.box.top < b.box.bottom &&
          b.box.top < a.box.bottom,
      )
      .map((b) => `${a.label ?? ""} / ${b.label ?? ""}`),
  );

  return [...outside, ...overlapping];
}

describe("lesson plots", () => {
  it("names each point beside its dot and gives screen readers the axes and every point", async () => {
    await atViewport(NARROW_PHONE, async () => {
      renderLessonPlayer({ lesson: buildLesson([check(DETECTOR_SCAN_PLOT)]) });

      const chart = page.getByRole("figure", { name: DETECTOR_SCAN_PLOT.title });

      await expect.element(chart).toBeVisible();

      const labels = drawnTexts(chart).map(({ label }) => label);

      expect(labels).toStrictEqual(expect.arrayContaining(["A", "B", "C", "D", "E"]));
      await expect.poll(() => crowdedTexts(chart)).toStrictEqual([]);

      const texts = drawnTexts(chart);
      const lowestY = texts.find(({ label }) => label === "800");
      const firstX = texts.find(({ label }) => label === "1");

      expect((firstX?.box.left ?? 0) - (lowestY?.box.right ?? 0)).toBeGreaterThanOrEqual(2);

      await expect
        .element(chart.getByText("Horizontal axis: Detector position, from 0.5 mm to 5.5 mm"))
        .toBeInTheDocument();

      await expect.element(chart.getByRole("rowheader", { name: "C" })).toBeInTheDocument();
      await expect.element(chart.getByRole("cell", { name: "952 counts/s" })).toBeInTheDocument();
      await expect.element(chart.getByRole("list")).not.toBeInTheDocument();
      await expect.element(chart.getByText(/Source/u)).not.toBeInTheDocument();

      await expectAccessibleScreen("a question with a scatter plot");
    });
  });
});
