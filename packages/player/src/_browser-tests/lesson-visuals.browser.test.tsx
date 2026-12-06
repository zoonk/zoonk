import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { expectAccessibleScreen } from "../_test-utils/accessibility";
import { expectCount } from "../_test-utils/activity-player";
import { atViewport } from "../_test-utils/browser-viewport";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";
import { lawTimeline, lettersChart } from "../preview/preview-visuals";

const PHONE = { height: 812, width: 375 };

function check(content: object) {
  const base = teachingStep("check");
  return { ...base, content: { ...base.content, ...content } };
}

describe("lesson visuals", () => {
  it("shows a table written after a guess's question as a table, above the question", async () => {
    const hook = teachingStep("hook");

    if (hook.content.variant !== "guess") {
      throw new Error("The shared hook fixture is a guess.");
    }

    const question = "Renan mede uma peça de 50,0 mm. Qual sensor agrupa leituras perto dela?";

    const lesson = buildLesson([
      {
        ...hook,
        content: {
          ...hook.content,
          question: `${question}\n\n| Sensor | mm |\n|---|---:|\n| A | 49,8; 49,9 |\n| B | 51,0; 51,1 |`,
        },
      },
    ]);

    renderLessonPlayer({ lesson });

    const table = page.getByRole("table");

    await expect.element(table.getByRole("columnheader", { name: "Sensor" })).toBeVisible();
    await expect.element(table.getByRole("cell", { exact: true, name: "B" })).toBeVisible();
    await expect.element(page.getByRole("heading", { name: question })).toBeVisible();
    await expect.element(page.getByText("|---", { exact: false })).not.toBeInTheDocument();
  });

  it("shows a table written in a worked example's step as a table", async () => {
    const worked = teachingStep("workedExample");

    const lesson = buildLesson([
      {
        ...worked,
        content: {
          ...worked.content,
          result: "The sum is _(8, 8) N_: right and up.",
          steps: [
            { text: "Add the horizontal parts, then the vertical ones." },
            {
              text: "Put each force on its axis:\n\n| Force | x (N) | y (N) |\n|---|---:|---:|\n| A | 12 | 5 |\n| B | -4 | 3 |",
            },
          ],
        },
      },
    ]);

    renderLessonPlayer({ lesson });

    await page.getByRole("button", { name: "Next step" }).click();

    const table = page.getByRole("table");

    await expect.element(table.getByRole("columnheader", { name: "x (N)" })).toBeVisible();
    await expect.element(table.getByRole("cell", { exact: true, name: "12" })).toBeVisible();
    await expect.element(page.getByText("Put each force on its axis:")).toBeVisible();
    await expect.element(page.getByText("|---", { exact: false })).not.toBeInTheDocument();

    const emphasis = page.getByText("(8, 8) N", { exact: true });

    await expect.element(emphasis).toBeVisible();
    expect(emphasis.element().tagName).toBe("EM");
  });

  it("draws a chart from its data, with every value for screen readers", async () => {
    const explanation = teachingStep("explanation");

    const lesson = buildLesson([
      { ...explanation, content: { ...explanation.content, visual: lettersChart } },
    ]);

    await atViewport(PHONE, async () => {
      renderLessonPlayer({ lesson });

      const chart = page.getByRole("figure", { name: "Ofícios respondidos por mês" });

      await expect.element(chart).toBeVisible();
      await expect.element(chart.getByRole("rowheader", { name: "Junho" })).toBeInTheDocument();
      await expect.element(chart.getByRole("cell", { name: "36" })).toBeInTheDocument();

      expect(chart.element().querySelectorAll("rect")).toHaveLength(3);

      await expectAccessibleScreen("an explanation with a chart");
    });
  });

  it("lists a timeline's events in order with their dates", async () => {
    const lesson = buildLesson([check({ visual: lawTimeline })]);
    renderLessonPlayer({ lesson });

    const timeline = page.getByRole("figure", { name: "Leis que organizam o serviço público" });
    await expectCount(timeline.getByRole("listitem"), 2);

    await expect.element(timeline.getByText("1988")).toBeVisible();
    await expect.element(timeline.getByText("Lei nº 8.112, dos servidores federais")).toBeVisible();

    await expectAccessibleScreen("a question with a timeline");
  });

  it("takes a first guess while its optional picture is still pending", async () => {
    const hook = teachingStep("hook");

    const lesson = buildLesson([
      {
        ...hook,
        content: {
          ...hook.content,
          image: { alt: "An electron cloud", prompt: "An electron cloud" },
        },
        image: null,
        imagePending: true,
      },
    ]);

    renderLessonPlayer({ lesson });

    await expect.element(page.getByText("Drawing the picture…")).toBeVisible();

    await page.getByRole("radio").first().click();

    await expect.element(page.getByRole("button", { name: "See answer" })).toBeEnabled();

    await page.getByRole("button", { name: "See answer" }).click();

    await expect.element(page.getByRole("button", { exact: true, name: "Continue" })).toBeVisible();
  });

  it("describes a question's picture that never came, so the question still reads", async () => {
    const request = { alt: "Otávio stands next to a blue bike", prompt: "Otávio next to a bike" };
    const lesson = buildLesson([check({ image: request })]);

    renderLessonPlayer({ lesson });

    await expect.element(page.getByText(request.alt)).toBeVisible();
    await expect.element(page.getByText("Drawing the picture…")).not.toBeInTheDocument();
  });
});
