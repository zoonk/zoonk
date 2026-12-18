import { type Presentation } from "@zoonk/core/library/presentations/contract";
import { engineModeFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { pressOnSlider } from "../_test-utils/activity-player";
import { atViewport } from "../_test-utils/browser-viewport";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { stubTutorApi } from "../_test-utils/tutor-api";
import { buildTutor } from "../_test-utils/tutor-config";
import { buildLesson } from "../preview/preview-lesson";
import { explanationStep, teachingStep } from "../preview/preview-steps";

describe("lesson forms", () => {
  it("shows the approved drawing on the screen immediately and takes it back on Undo", async () => {
    await atViewport({ height: 844, width: 390 }, async () => {
      const step = explanationStep({ text: "Try a larger monthly payment." });
      const lesson = buildLesson([step, teachingStep("check")]);
      const api = stubTutorApi({ lesson });

      const question = api.question({
        answer: "Here is this screen with a slider.",
        question: "Let me change amounts",
        status: "completed",
      });

      const { fields, data } = engineModeFixtures.formulaModel.calculator;

      const change = {
        canApply: true,
        forms: ["explorable" as const],
        id: crypto.randomUUID(),
        reach: ["screen" as const, "lessons" as const],
        status: "proposed" as const,
        text: question.question,
      };

      const figure = {
        content: { data, fields, template: "formulaModel" as const },
        form: "explorable" as const,
        id: crypto.randomUUID(),
        status: "ready" as const,
      };

      api.questions.push({ ...question, figure, teachingChange: change });

      const tutor = buildTutor();

      tutor.connection.fetch = async (input, init) => {
        const request = new Request(input, init);

        if (!request.url.endsWith("/decisions")) {
          return fetch(input, init);
        }

        const decision = await request.text();
        const status = decision.includes("undone") ? ("undone" as const) : ("applied" as const);

        const saved = { ...change, canApply: false, status } as const;
        api.questions = [{ ...question, figure, teachingChange: saved }];

        return Response.json({ change: saved, figure, planChange: null });
      };

      renderLessonPlayer({ lesson, tutor });
      const slider = page.getByRole("slider", { name: "Extra per month" });
      const ask = page.getByRole("button", { name: "Ask Pip" });
      const dialog = page.getByRole("dialog");
      const close = dialog.getByRole("button", { name: "Close questions" });

      await ask.click();
      await dialog.getByRole("button", { name: "Apply" }).click();

      await expect.element(dialog.getByRole("button", { name: "Undo" })).toBeVisible();

      await close.click();

      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(slider).toBeVisible();

      await ask.click();
      await dialog.getByRole("button", { name: "Undo" }).click();

      await expect
        .element(dialog.getByText("Undone. Your lessons stay as they were."))
        .toBeVisible();

      await close.click();

      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(slider).not.toBeInTheDocument();
    });
  });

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

  it("names an applied drawing with sliders Explore and keeps the lesson's own drawing a flip away", async () => {
    const { data, fields } = engineModeFixtures.formulaModel.calculator;
    const step = explanationStep({ text: "Try a larger monthly payment." });
    const lesson = buildLesson([step, teachingStep("check")]);

    const view: Presentation = {
      applied: [
        {
          changeId: crypto.randomUUID(),
          explore: { data, fields, template: "formulaModel" },
          form: "diagram",
          stepId: step.id,
        },
      ],
      available: [],
      lead: "diagram",
      original: "diagram",
      ready: [],
      stepId: step.id,
      worldLine: null,
    };

    const adapters = buildAdapters(lesson, {
      presentation: { change: () => Promise.resolve(view), view },
    });

    renderLessonPlayer({ adapters, lesson });

    const slider = page.getByRole("slider", { name: "Extra per month" });

    await expect.element(slider).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Explore" })).not.toBeInTheDocument();

    await page.getByRole("button", { name: "Diagram" }).click();

    await expect.element(slider).not.toBeInTheDocument();

    await page.getByRole("button", { name: "Explore" }).click();

    await expect.element(slider).toBeVisible();
  });
});
