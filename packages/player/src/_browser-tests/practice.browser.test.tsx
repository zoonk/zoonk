import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { activityStep, teachingStep } from "../preview/preview-steps";

const updateLessonPlace = async () => ({ status: "updated" as const });

function button(name: string | RegExp) {
  return page.getByRole("button", { name });
}

describe("Hands-on practice", () => {
  it("waits for a valid allocation and lets a learner explore another split without a verdict or another save", async () => {
    const sheet = activityContentFixtures.sheet;

    const rows = sheet.fields.rows.map((row) =>
      "edit" in row && row.edit ? { ...row, edit: { ...row.edit, step: 300 } } : row,
    );

    const content = { ...sheet, fields: { ...sheet.fields, rows } };
    const lesson = buildLesson([activityStep({ content }), teachingStep("check")]);
    const adapters = buildAdapters(lesson);
    renderLessonPlayer({ adapters, lesson });
    await button(/^Start/u).click();
    const result = button(/^See result/u);

    await expect.element(result).toHaveAttribute("aria-disabled", "true");

    await button("Hint").click();
    const add = button("Increase Savings");
    await add.click();
    await add.click();

    await expect.element(result).toHaveAttribute("aria-disabled", "true");
    expect(adapters.checkStep).not.toHaveBeenCalled();

    await button("Decrease Savings").click();
    await result.click();

    await expect.element(page.getByText("Savings after six months")).toBeVisible();
    expect(page.getByLabelText("Answer feedback").query()).toBeNull();

    await button(/^Continue/u).click();
    await button("Previous screen").click();
    await button("Try again").click();
    await button("Increase Leisure").click();
    await result.click();

    await expect.element(page.getByText("Savings after six months")).toBeVisible();

    expect(adapters.checkStep).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ usedHelp: true }),
    );
  });

  it("reopens the same allocation and hint without starting another visit on load", async () => {
    const step = activityStep({ content: activityContentFixtures.sheet });
    const lesson = buildLesson([step]);

    const first = renderLessonPlayer({
      adapters: buildAdapters(lesson, { updateLessonPlace }),
      lesson,
    });

    await button(/^Start/u).click();
    await button("Increase Savings").click();
    await button("Hint").click();
    first.unmount();
    const adapters = buildAdapters(lesson, { updateLessonPlace });

    renderLessonPlayer({
      adapters,
      lesson,
      place: {
        atMap: false,
        examples: [],
        guesses: [],
        missing: [],
        round: 0,
        samples: [],
        stepId: step.id,
        view: "exercise",
      },
    });

    await expect
      .element(page.getByText("Use plus and minus to adjust either amount."))
      .toBeVisible();

    await expect.element(button("Decrease Savings")).toBeEnabled();
    expect(adapters.startLesson).not.toHaveBeenCalled();
  });

  it("shows the first authored hint after active time without a new best allocation", async () => {
    await page.viewport(390, 650);

    const content = {
      ...activityContentFixtures.sheet,
      prompt:
        "Rent and food are already covered. You still have R$300 for the month. Choose how much to set aside for later and how much to spend on leisure. Can you split the money so that every real has a job?",
    };

    vi.useFakeTimers({ shouldAdvanceTime: true });

    try {
      renderLessonPlayer({ lesson: buildLesson([activityStep({ content })]) });
      await button(/^Start/u).click();
      const cue = page.getByText("Use plus and minus to adjust either amount.");
      await vi.advanceTimersByTimeAsync(60_000);
      await button("Increase Savings").click();
      await vi.advanceTimersByTimeAsync(60_000);
      await button("Decrease Savings").click();

      expect(cue.query()).toBeNull();

      const top = button("Increase Savings").element().getBoundingClientRect().top;
      await vi.advanceTimersByTimeAsync(31_000);

      await expect.element(cue).toBeVisible();

      await vi.advanceTimersByTimeAsync(1000);

      expect(button("Increase Savings").element().getBoundingClientRect().top).toBe(top);

      expect(cue.element().getBoundingClientRect().bottom).toBeLessThanOrEqual(
        button(/^See result/u)
          .element()
          .getBoundingClientRect().top,
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
