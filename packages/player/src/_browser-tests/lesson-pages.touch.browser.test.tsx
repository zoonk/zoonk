import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { atViewport } from "../_test-utils/browser-viewport";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { languageStep, teachingStep } from "../preview/preview-steps";

describe("lesson pages on a touch screen", () => {
  it("keeps the question opposite its answers and the action bar in landscape", async () => {
    await atViewport({ height: 820, width: 1180 }, async () => {
      renderLessonPlayer({ lesson: buildLesson([languageStep("translation")]) });

      const question = page.getByRole("heading", { name: "aluguel" });
      const option = page.getByRole("radio").first();

      await expect.element(option).toBeVisible();

      const main = page.getByRole("main").element();
      const middle = main.getBoundingClientRect().left + main.clientWidth / 2;

      expect(question.element().getBoundingClientRect().right).toBeLessThanOrEqual(middle);
      expect(option.element().getBoundingClientRect().left).toBeGreaterThanOrEqual(middle);

      const bar = page
        .getByRole("button", { name: /^Check/u })
        .element()
        .closest('[data-slot="bottom-bar"]');

      expect(bar?.getBoundingClientRect().left).toBeGreaterThanOrEqual(middle);
    });
  });

  it("keeps the action bar on the trailing page of a screen with nothing to split", async () => {
    await atViewport({ height: 820, width: 1180 }, async () => {
      renderLessonPlayer({ lesson: buildLesson([teachingStep("summary")]) });

      const action = page.getByRole("button", { name: /^Continue/u });

      await expect.element(action).toBeVisible();

      const main = page.getByRole("main").element();
      const middle = main.getBoundingClientRect().left + main.clientWidth / 2;
      const bar = action.element().closest('[data-slot="bottom-bar"]');

      expect(bar?.getBoundingClientRect().left).toBeGreaterThanOrEqual(middle);
    });
  });

  it("keeps the recap in the open sidebar on a portrait tablet", async () => {
    await atViewport({ height: 1366, width: 1024 }, async () => {
      renderLessonPlayer({
        lesson: buildLesson([teachingStep("explanation"), teachingStep("check")]),
      });

      await page.getByRole("button", { name: /^Continue/u }).click();

      const aside = page.getByRole("complementary", { name: "Help with this screen" });

      await expect.element(aside.getByText("From the lesson")).toBeVisible();
      await expect.element(aside.getByText("A cloud, not a little ball")).toBeVisible();

      await expect
        .element(page.getByRole("button", { name: /From the lesson/u }))
        .not.toBeInTheDocument();
    });
  });
});
