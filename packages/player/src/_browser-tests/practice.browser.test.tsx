import { type LessonPlaceInput } from "@zoonk/core/lesson-player/lesson-place-contract";
import { activityContentFixtures, regionPractice } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { sortCard, valueInput } from "../_test-utils/activity-player";
import {
  buildAdapters,
  renderLessonPlayer,
  runAnswer,
  startedRun,
} from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { activityStep, teachingStep } from "../preview/preview-steps";

const updateLessonPlace = async () => ({ status: "updated" as const });

function button(name: string | RegExp) {
  return page.getByRole("button", { name });
}

describe("Hands-on practice", () => {
  it("allows a tiny district by name, keeps a partial map ungraded and shows both picks on a miss", async () => {
    const content = {
      ...regionPractice,
      fields: {
        baseMapId: "brazil-states",
        places: [],
        target: { count: 2, ids: ["BR-SP", "BR-MG"] },
      },
      prompt: "Mark São Paulo and Minas Gerais.",
    };

    renderLessonPlayer({ lesson: buildLesson([activityStep({ content })]) });
    await button(/^Start/u).click();
    const first = page.getByRole("combobox", { name: "Your answer 1/2" });
    const second = page.getByRole("combobox", { name: "Your answer 2/2" });
    await first.selectOptions("BR-DF");

    await expect.element(button(/^Check/u)).toHaveAttribute("aria-disabled", "true");

    await second.selectOptions("BR-SP");
    await button(/^Check/u).click();

    await expect.element(page.getByText("Federal District and São Paulo")).toBeVisible();

    await expect
      .element(page.getByText("São Paulo and Minas Gerais", { exact: true }))
      .toBeVisible();
  });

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

  it("resumes unfinished sorting from the last sync on another device", async () => {
    const content = {
      ...activityContentFixtures.categorize,
      practice: activityContentFixtures.sheet.practice,
    };

    const lesson = buildLesson([activityStep({ content })]);
    const update = vi.fn(async (_input: LessonPlaceInput) => updateLessonPlace());
    const adapters = buildAdapters(lesson, { updateLessonPlace: update });
    const first = renderLessonPlayer({ adapters, lesson });
    await button(/^Start/u).click();
    await sortCard({ group: "Same substance", item: "Melting ice" });
    await button("Hint").click();
    first.unmount();
    localStorage.clear();
    renderLessonPlayer({ adapters, lesson, place: update.mock.lastCall?.[0].place });

    await expect.element(page.getByText("1 of 3 sorted", { exact: true })).toBeVisible();

    await expect
      .element(page.getByText("Use plus and minus to adjust either amount."))
      .toBeVisible();

    await expect.element(button(/^Check/u)).toHaveAttribute("aria-disabled", "true");
  });

  it("keeps the resumed allocation when reviewing a previous result and continuing", async () => {
    const check = teachingStep("check");
    const sheet = activityStep({ content: activityContentFixtures.sheet });
    const lesson = buildLesson([check, sheet]);
    const resume = [runAnswer({ answer: { kind: "check", optionId: "likely" }, stepId: check.id })];

    const place: LessonPlaceInput["place"] = {
      atMap: false,
      draft: {
        answer: { inputs: [{ name: "savings", value: 100 }], kind: "inputs" },
        revision: 3,
        shown: 0,
        work: {},
      },
      examples: [],
      guesses: [],
      missing: [],
      round: 0,
      samples: [],
      stepId: sheet.id,
      view: "exercise",
    };

    const adapters = buildAdapters(lesson, {
      startLesson: async () => ({ ...startedRun({ answers: resume }), place }),
      updateLessonPlace,
    });

    renderLessonPlayer({ adapters, lesson, place, resume });

    await expect.element(page.getByText("R$200 left to allocate.")).toBeVisible();

    await button("Previous screen").click();
    await button(/^Continue/u).click();

    await expect.element(page.getByText("R$200 left to allocate.")).toBeVisible();
  });

  it("grades a typed number without crediting skipped operations or replacing the entry", async () => {
    const content = {
      ...activityContentFixtures.stepSolver,
      check: {
        ...activityContentFixtures.balance.check,
        answer: 3.6,
        question: "How much tax?",
        unit: "$",
      },
      practice: activityContentFixtures.sheet.practice,
    };

    renderLessonPlayer({ lesson: buildLesson([activityStep({ content })]) });
    await button(/^Start/u).click();
    await valueInput().fill("3.6");
    await button("Add the tax").click();

    await expect.element(valueInput()).toHaveValue("$3.6");

    await button(/^Check/u).click();

    await expect.element(button(/^Continue/u)).toBeVisible();
    expect(page.getByText("Tax is charged on the sale price.").query()).toBeNull();

    await button("Try again").click();
    await button("Take 25% off").click();
    await button("$45").click();

    await expect.element(valueInput()).toHaveValue("");
    expect(page.getByText(/8% of .45 =/u).query()).toBeNull();

    await valueInput().fill("3.6");
    await button(/^Check/u).click();

    await expect.element(page.getByText("Tax is charged on the sale price.")).toBeVisible();
  });

  it("reopens the same allocation and hint without starting another visit on load", async () => {
    const step = activityStep({ content: activityContentFixtures.sheet });
    const lesson = buildLesson([step]);

    const first = renderLessonPlayer({
      adapters: buildAdapters(lesson, { updateLessonPlace: async () => null }),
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
