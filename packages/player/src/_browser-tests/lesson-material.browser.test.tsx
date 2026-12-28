import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";

const NOT_IN_MATERIAL = "Not in your material";

describe("a lesson built from the learner's material", () => {
  it("cites a screen's slide and says when an explanation isn't in the material", async () => {
    const fromSlide = {
      ...teachingStep("explanation"),
      citation: {
        kind: "material" as const,
        page: 3,
        title: "Aula 5 - Glicolise",
        unit: "slide" as const,
      },
    };

    const beyondSlides = {
      ...teachingStep("explanation"),
      citation: { kind: "notInMaterial" as const },
    };

    renderLessonPlayer({ lesson: buildLesson([fromSlide, beyondSlides, teachingStep("check")]) });

    // The first copy ends the page the learner reads, which one column hides.
    await expect
      .element(page.getByLabelText("From your material: Aula 5 - Glicolise, slide 3").last())
      .toBeVisible();

    await expect.element(page.getByText(NOT_IN_MATERIAL)).not.toBeInTheDocument();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByText(NOT_IN_MATERIAL).last()).toBeVisible();

    await expect.element(page.getByLabelText(/^From your material/u)).not.toBeInTheDocument();
  });
});
