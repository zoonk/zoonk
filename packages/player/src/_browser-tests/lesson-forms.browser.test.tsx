import { type Presentation } from "@zoonk/core/library/presentations/contract";
import { engineModeFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { pressOnSlider } from "../_test-utils/activity-player";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { explanationStep, teachingStep } from "../preview/preview-steps";

describe("lesson forms", () => {
  it("keeps a learner's slider input while another view is being drawn and after flipping back", async () => {
    const { fields } = engineModeFixtures.formulaModel.calculator;

    const step = explanationStep({
      explore: {
        data: engineModeFixtures.formulaModel.calculator.data,
        fields,
        template: "formulaModel",
      },
      text: "Try a larger monthly payment.",
    });

    const lesson = buildLesson([step, teachingStep("check")]);

    const view: Presentation = {
      available: ["table"],
      lead: "explorable",
      original: "explorable",
      ready: [],
      stepId: step.id,
      worldLine: null,
    };

    const drawing = Promise.withResolvers<Presentation>();

    const adapters = buildAdapters(lesson, {
      presentation: { change: () => drawing.promise, view },
    });

    renderLessonPlayer({ adapters, lesson });
    await pressOnSlider("Extra per month", "ArrowRight", 2);
    const slider = page.getByRole("slider", { name: "Extra per month" });
    await page.getByRole("button", { name: "Table" }).click();

    await expect.element(slider).toHaveAttribute("aria-valuenow", "100");

    drawing.resolve({
      ...view,
      available: [],
      ready: [{ form: "table", table: { headings: ["Month", "Extra"], rows: [["March", "100"]] } }],
    });

    await expect.element(page.getByRole("table")).toBeVisible();
    await expect.element(slider).not.toBeInTheDocument();

    await page.getByRole("button", { name: "Explore" }).click();

    await expect.element(slider).toHaveAttribute("aria-valuenow", "100");
  });
});
