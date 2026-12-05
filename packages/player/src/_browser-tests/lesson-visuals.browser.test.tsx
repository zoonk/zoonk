import { type LessonVisual } from "@zoonk/core/library/steps/contract/step-contract";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { page } from "vitest/browser";
import { expectAccessibleScreen } from "../_test-utils/accessibility";
import { expectCount } from "../_test-utils/activity-player";
import { atViewport } from "../_test-utils/browser-viewport";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { type LessonPlayerAdapters } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { inlineImage, teachingStep } from "../preview/preview-steps";
import {
  japaneseRegionsChart,
  lawTimeline,
  lettersChart,
  visitorsChart,
} from "../preview/preview-visuals";

const PHONE = { height: 812, width: 375 };

const PICTURE_POLL_MS = 4000;

function overlappingLabels(chart: Element): string[] {
  const boxes = [...chart.querySelectorAll("svg text")].map((text) => ({
    box: text.getBoundingClientRect(),
    label: text.textContent,
  }));

  return boxes.flatMap((a, index) =>
    boxes
      .slice(index + 1)
      .filter(
        (b) =>
          a.box.left < b.box.right &&
          b.box.left < a.box.right &&
          a.box.top < b.box.bottom &&
          b.box.top < a.box.bottom,
      )
      .map((b) => `${a.label} / ${b.label}`),
  );
}

function check(content: object) {
  const base = teachingStep("check");
  return { ...base, content: { ...base.content, ...content } };
}

describe("lesson visuals", () => {
  it("shows a table written in the screen's text as a table, with angle-quoted words in italics", async () => {
    const lesson = buildLesson([
      check({
        context:
          "Lídia anotou os ofícios no quadro a seguir:\n\n| Mês | Recebidos |\n|---|---:|\n| Maio | 40 |\n| Junho | 30 |\n\nA legenda «Junho teve menos» combina?",
      }),
    ]);

    renderLessonPlayer({ lesson });

    const table = page.getByRole("table");

    await expect.element(table.getByRole("columnheader", { name: "Recebidos" })).toBeVisible();
    await expect.element(table.getByRole("cell", { name: "30" })).toBeVisible();
    await expect.element(page.getByText("|---|")).not.toBeInTheDocument();

    const quoted = page.getByText("Junho teve menos", { exact: true });

    await expect.element(quoted).toBeVisible();
    expect(quoted.element().tagName).toBe("EM");
    await expect.element(page.getByText("«", { exact: false })).not.toBeInTheDocument();
  });

  it("shows a guess's data table above its question", async () => {
    const hook = teachingStep("hook");

    if (hook.content.variant !== "guess") {
      throw new Error("The shared hook fixture is a guess.");
    }

    const lesson = buildLesson([
      {
        ...hook,
        content: {
          ...hook.content,
          question:
            "Um setor anotou os ofícios que recebeu:\n\n| Mês | Recebidos |\n| --- | ---: |\n| Maio | 40 |\n| Junho | 30 |\n\nEm qual mês recebeu menos?",
        },
      },
    ]);

    renderLessonPlayer({ lesson });

    await expect.element(page.getByRole("table")).toBeVisible();

    await expect
      .element(page.getByRole("heading", { name: "Em qual mês recebeu menos?" }))
      .toBeVisible();
  });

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

  it("tells five lines apart by color and by the shape of their points", async () => {
    const regions: LessonVisual = {
      ...lettersChart,
      chart: "line",
      series: ["Norte", "Nordeste", "Sudeste", "Sul", "Centro-Oeste"].map((name, index) => ({
        name,
        values: [30 + index, 36 - index, 40 + index],
      })),
      title: "Ofícios respondidos por região",
    };

    renderLessonPlayer({ lesson: buildLesson([check({ visual: regions })]) });

    const chart = page.getByRole("figure", { name: regions.title });

    await expect.element(chart).toBeVisible();

    const points = [...chart.element().querySelectorAll("svg[viewBox^='0 0'] path")];
    const firstOfEachLine = points.filter((_, index) => index % regions.categories.length === 0);

    expect(firstOfEachLine).toHaveLength(regions.series.length);
    expect(new Set(firstOfEachLine.map((point) => getComputedStyle(point).color)).size).toBe(5);
    expect(new Set(firstOfEachLine.map((point) => point.getAttribute("d"))).size).toBe(5);
    expect(chart.element().querySelectorAll("li svg path")).toHaveLength(regions.series.length);
  });

  it("labels every day of a line chart on a phone, breaking long names over two lines", async () => {
    const days: LessonVisual = {
      ...lettersChart,
      axisStart: 0,
      categories: ["Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira"],
      chart: "line",
      series: [{ name: "Pedidos", values: [3, 7, 7, 4] }],
      title: "Pedidos de Renan",
    };

    await atViewport(PHONE, async () => {
      renderLessonPlayer({ lesson: buildLesson([check({ visual: days })]) });

      const chart = page.getByRole("figure", { name: days.title });

      await expect.element(chart).toBeVisible();

      const labels = [...chart.element().querySelectorAll("svg text")].map(
        (text) => text.textContent,
      );

      expect(labels).toStrictEqual(expect.arrayContaining(days.categories));
      expect(labels).toStrictEqual(expect.arrayContaining(["0", "2", "4", "6", "8"]));
    });
  });

  it("names every bar of a chart in full on a narrow phone, with no text outside the card", async () => {
    const regions: LessonVisual = {
      ...lettersChart,
      categories: ["Norte", "Nordeste", "Sudeste", "Sul", "Centro-Oeste"],
      series: [{ name: "Ofícios respondidos", values: [18, 42, 64, 30, 22] }],
      title: "Ofícios respondidos por região",
    };

    await atViewport({ height: 640, width: 320 }, async () => {
      renderLessonPlayer({ lesson: buildLesson([check({ visual: regions })]) });

      const chart = page.getByRole("figure", { name: regions.title });

      await expect.element(chart).toBeVisible();

      const textsOutsideCard = () => {
        const card = chart.element().getBoundingClientRect();

        return [...chart.element().querySelectorAll("svg text")]
          .filter((text) => {
            const box = text.getBoundingClientRect();
            return box.left < card.left || box.right > card.right;
          })
          .map((text) => text.textContent);
      };

      await expect.poll(textsOutsideCard).toStrictEqual([]);

      const labels = [...chart.element().querySelectorAll("svg text")].map(
        (text) => text.textContent,
      );

      expect(labels).toStrictEqual(expect.arrayContaining(regions.categories));
    });
  });

  it("scales a chart with a larger browser text size, so its labels don't overlap", async () => {
    const days: LessonVisual = {
      ...lettersChart,
      categories: ["Norte", "Sudeste", "Nordeste", "Centro"],
      series: [{ name: "Ofícios respondidos", values: [18, 42, 64, 30] }],
      title: "Ofícios respondidos por zona",
    };

    document.documentElement.style.fontSize = "200%";

    onTestFinished(() => {
      document.documentElement.style.removeProperty("font-size");
    });

    await atViewport({ height: 640, width: 320 }, async () => {
      renderLessonPlayer({ lesson: buildLesson([check({ visual: days })]) });

      const chart = page.getByRole("figure", { name: days.title });

      await expect.element(chart).toBeVisible();

      await expect.poll(() => overlappingLabels(chart.element())).toStrictEqual([]);
    });
  });

  it("measures names in the chart's font, so Japanese names don't overlap under their bars", async () => {
    await atViewport({ height: 640, width: 320 }, async () => {
      renderLessonPlayer({ lesson: buildLesson([check({ visual: japaneseRegionsChart })]) });

      const chart = page.getByRole("figure", { name: japaneseRegionsChart.title });

      await expect.element(chart).toBeVisible();
      await expect.poll(() => overlappingLabels(chart.element())).toStrictEqual([]);

      const labels = [...chart.element().querySelectorAll("svg text")].map(
        (text) => text.textContent,
      );

      expect(labels).toStrictEqual(expect.arrayContaining(japaneseRegionsChart.categories));
    });
  });

  it("prints a cropped axis's ticks with the decimals that tell them apart", async () => {
    renderLessonPlayer({ lesson: buildLesson([check({ visual: visitorsChart })]) });

    const chart = page.getByRole("figure", { name: visitorsChart.title });

    await expect.element(chart).toBeVisible();

    const ticks = [...chart.element().querySelectorAll("svg text")].map((text) => text.textContent);

    expect(ticks).toStrictEqual(
      expect.arrayContaining(["10K", "10.1K", "10.2K", "10.3K", "10.4K"]),
    );
  });

  it("names a chart's unit once beside its value label, not on each number", async () => {
    const distance: LessonVisual = { ...lettersChart, title: "Distância", unit: "km" };
    renderLessonPlayer({ lesson: buildLesson([check({ visual: distance })]) });

    const chart = page.getByRole("figure", { name: distance.title });

    await expect.element(chart.getByText("Ofícios (km)")).toBeVisible();

    const labels = [...chart.element().querySelectorAll("svg text")].map(
      (text) => text.textContent,
    );

    expect(labels).toStrictEqual(expect.arrayContaining(["0", "35"]));
    expect(labels.filter((label) => label?.includes("km"))).toStrictEqual([]);
  });

  it("keeps a percent on each number and out of the value label", async () => {
    const share: LessonVisual = { ...lettersChart, title: "Participação", unit: "%" };
    renderLessonPlayer({ lesson: buildLesson([check({ visual: share })]) });

    const chart = page.getByRole("figure", { name: share.title });

    await expect.element(chart).toBeVisible();

    const labels = [...chart.element().querySelectorAll("svg text")].map(
      (text) => text.textContent,
    );

    expect(labels).toStrictEqual(expect.arrayContaining(["0%", "35%"]));
    expect(chart.element().textContent).not.toContain("(%)");
  });

  it("keeps a currency on each number, with the rest of its unit beside the value label", async () => {
    const pay: LessonVisual = { ...lettersChart, title: "Salário", unit: "R$ por hora" };
    renderLessonPlayer({ lesson: buildLesson([check({ visual: pay })]) });

    const chart = page.getByRole("figure", { name: pay.title });

    await expect.element(chart.getByText("Ofícios (por hora)")).toBeVisible();

    const labels = [...chart.element().querySelectorAll("svg text")].map(
      (text) => text.textContent,
    );

    expect(labels).toStrictEqual(expect.arrayContaining(["R$35"]));
  });

  it("starts a chart's axis where a screen about a cropped axis says", async () => {
    const cropped: LessonVisual = {
      ...lettersChart,
      axisStart: 30,
      title: "Ofícios respondidos, com o eixo a partir de 30",
    };

    renderLessonPlayer({ lesson: buildLesson([check({ visual: cropped })]) });

    const chart = page.getByRole("figure", { name: cropped.title });

    await expect.element(chart).toBeVisible();

    const ticks = [...chart.element().querySelectorAll("svg text")].map((text) => text.textContent);

    expect(ticks).toContain("30");
    expect(ticks).not.toContain("0");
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

  it("takes answers while a question's picture is drawn, then shows it", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });

    onTestFinished(() => {
      vi.useRealTimers();
    });

    const request = { alt: "Otávio stands next to a blue bike", prompt: "Otávio next to a bike" };
    const base = check({ image: request, question: "Which caption fits the picture?" });
    const step = { ...base, image: null, imagePending: true };
    const lesson = buildLesson([step]);
    const drawn = inlineImage({ alt: request.alt });

    const getLessonPictures = vi
      .fn<NonNullable<LessonPlayerAdapters["getLessonPictures"]>>()
      .mockResolvedValue([]);

    renderLessonPlayer({ adapters: buildAdapters(lesson, { getLessonPictures }), lesson });

    await expect
      .element(page.getByRole("status").filter({ hasText: "Drawing the picture…" }))
      .toBeVisible();

    await expect.element(page.getByText(request.alt)).toBeVisible();

    const firstOption = page.getByRole("radio").first();

    await expect.element(firstOption).toBeEnabled();

    await firstOption.click();
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByRole("radio").first()).toHaveAttribute("aria-checked", "true");

    getLessonPictures.mockResolvedValue([{ image: drawn, stepId: step.id }]);
    await vi.advanceTimersByTimeAsync(PICTURE_POLL_MS);

    await expect.element(page.getByRole("img", { name: request.alt })).toBeVisible();
    await expect.element(page.getByRole("radio").first()).toHaveAttribute("aria-checked", "true");
  });

  it("describes a question's picture that never came, so the question still reads", async () => {
    const request = { alt: "Otávio stands next to a blue bike", prompt: "Otávio next to a bike" };
    const lesson = buildLesson([check({ image: request })]);

    renderLessonPlayer({ lesson });

    await expect.element(page.getByText(request.alt)).toBeVisible();
    await expect.element(page.getByText("Drawing the picture…")).not.toBeInTheDocument();
  });
});
