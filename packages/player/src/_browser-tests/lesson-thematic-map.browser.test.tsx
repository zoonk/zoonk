import { loadBaseMap } from "@zoonk/core/library/activities/base-maps/load-base-map";
import { preloadBaseMaps } from "@zoonk/learn/maps/base-map-store";
import { LITERACY_MAP, TIME_ZONES_MAP } from "@zoonk/testing/fixtures/map-visuals";
import { beforeAll, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { atViewport } from "../_test-utils/browser-viewport";
import { MODULE_LOAD_TIMEOUT_MS } from "../_test-utils/module-load";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { regionsCheckContent } from "../preview/preview-maps";
import { contentStep, explanationStep } from "../preview/preview-steps";

const PHONE = { height: 900, width: 430 };

function explanationWith(visual: object) {
  return explanationStep({
    text: "Essa taxa muda muito de um estado para outro.",
    title: "Mapa",
    visual,
  });
}

function checkWith(visual: object) {
  return contentStep("check", {
    content: regionsCheckContent({
      answer: "northeast",
      question: "Em qual região ficam todos os estados com taxa acima de 15%?",
      visual,
    }),
  });
}

function figure() {
  return page.getByRole("figure", { name: LITERACY_MAP.title });
}

function legendButton(name: string) {
  return figure().getByRole("button", { exact: true, name });
}

function readout() {
  return document.querySelector<HTMLElement>("[data-slot=map-readout]");
}

function tapRegion(id: string) {
  const path = document.querySelector<SVGPathElement>(
    `[data-slot=map-drawing] path[data-region="${id}"]`,
  );

  const box = path?.getBoundingClientRect();

  if (!box) {
    throw new Error(`The map draws no ${id}.`);
  }

  const drawing = path?.closest("svg");

  drawing?.dispatchEvent(
    new MouseEvent("click", {
      bubbles: true,
      clientX: box.left + box.width / 2,
      clientY: box.top + box.height / 2,
    }),
  );
}

/**
 * A lesson loads its maps' drawings when it opens, and these lessons open on the map itself; React's
 * test `act` would hold back the redraw after a first suspend.
 */
async function loadDrawings() {
  await preloadBaseMaps(["brazil-states", "usa-states"]);
}

describe("thematic maps", () => {
  beforeAll(loadDrawings, MODULE_LOAD_TIMEOUT_MS);

  it("keeps a picked class accessible inline and shows its states in the enlarged map", async () => {
    renderLessonPlayer({ lesson: buildLesson([explanationWith(LITERACY_MAP)]) });

    await expect.element(legendButton("Até 5%")).toBeVisible();

    const labels = [...document.querySelectorAll("[data-slot=map-legend] button")].map(
      (button) => button.textContent,
    );

    expect(labels).toStrictEqual([
      "Até 5%",
      "Mais de 5% a 10%",
      "Mais de 10% a 15%",
      "Mais de 15%",
    ]);

    await legendButton("Mais de 15%").click();

    await expect.element(legendButton("Mais de 15%")).toHaveAttribute("aria-expanded", "true");

    const states = page.getByRole("list", { name: "Mais de 15%" });

    await expect.element(states.getByText("Alagoas")).toBeInTheDocument();
    await expect.element(states.getByText("17.7%")).toBeInTheDocument();
    expect(readout()?.getBoundingClientRect().height).toBeLessThanOrEqual(1);
    await expect.element(states.getByText("Bahia")).not.toBeInTheDocument();

    await figure().getByRole("button", { name: "Enlarge map" }).click();

    const enlarged = page.getByRole("dialog");
    const enlargedStates = enlarged.getByRole("list", { name: "Mais de 15%" });

    await expect.element(enlargedStates.getByText("Alagoas")).toBeVisible();
    await expect.element(enlargedStates.getByText("17.7%")).toBeVisible();

    await enlarged.getByRole("button", { exact: true, name: "Close" }).click();
    await legendButton("Mais de 15%").click();

    await expect.element(states).not.toBeInTheDocument();
  });

  it("reads out a tapped state's value and clears it on a second tap", async () => {
    renderLessonPlayer({ lesson: buildLesson([explanationWith(LITERACY_MAP)]) });

    await expect.element(legendButton("Até 5%")).toBeVisible();

    tapRegion("BR-BA");

    await expect.poll(() => readout()?.textContent).toBe("Bahia12.6%");

    tapRegion("BR-BA");

    await expect.poll(() => readout()?.textContent).toBe("");
  });

  it("picks Hawaii from a tap in the sea beside it", async () => {
    const drawing = await loadBaseMap("usa-states");
    const hawaii = drawing?.regions.find((region) => region.id === "US-HI")?.box;

    renderLessonPlayer({ lesson: buildLesson([explanationWith(TIME_ZONES_MAP)]) });

    await expect
      .element(
        page
          .getByRole("figure", { name: TIME_ZONES_MAP.title })
          .getByRole("button", { name: "Leste" }),
      )
      .toBeVisible();

    const svg = document.querySelector<SVGSVGElement>("[data-slot=map-drawing]");
    const matrix = svg?.getScreenCTM();

    if (!hawaii || !svg || !matrix) {
      throw new Error("The map draws no Hawaii.");
    }

    const east = new DOMPoint(
      hawaii.x + hawaii.width,
      hawaii.y + hawaii.height / 2,
    ).matrixTransform(matrix);

    const beside = { x: east.x + 6, y: east.y };
    const under = document.elementFromPoint(beside.x, beside.y);

    expect(under instanceof SVGElement ? under.dataset.region : undefined).toBeUndefined();

    svg.dispatchEvent(
      new MouseEvent("click", { bubbles: true, clientX: beside.x, clientY: beside.y }),
    );

    await expect.poll(() => readout()?.textContent).toBe("HavaíHavaí-Aleutas");
  });

  it("keeps a question's legend beside a tall map on a phone, under it with large text, and never answers from the legend", async () => {
    await atViewport(PHONE, async () => {
      renderLessonPlayer({ lesson: buildLesson([checkWith(LITERACY_MAP)]) });

      await expect.element(legendButton("Até 5%")).toBeVisible();

      const drawing = document.querySelector("[data-slot=map-drawing]")?.getBoundingClientRect();
      const legend = document.querySelector("[data-slot=map-legend]")?.getBoundingClientRect();

      expect(legend?.left).toBeGreaterThanOrEqual(drawing?.right ?? Infinity);

      const answerTop = page
        .getByRole("radio", { name: "Nordeste" })
        .element()
        .getBoundingClientRect().top;

      await legendButton("Mais de 10% a 15%").click();

      expect(
        page.getByRole("radio", { name: "Nordeste" }).element().getBoundingClientRect().top,
      ).toBe(answerTop);

      await expect.element(page.getByRole("radio", { name: "Nordeste" })).not.toBeChecked();
      await expect.element(page.getByRole("button", { name: /^Check/u })).toBeDisabled();

      document.documentElement.style.fontSize = "150%";

      try {
        await expect
          .poll(() => {
            const map = document.querySelector("[data-slot=map-drawing]")?.getBoundingClientRect();
            const list = document.querySelector("[data-slot=map-legend]")?.getBoundingClientRect();
            return (list?.top ?? 0) >= (map?.bottom ?? Infinity);
          })
          .toBe(true);
      } finally {
        document.documentElement.style.fontSize = "";
      }
    });
  });

  it("keeps a wide map full width in a question, with its legend under it", async () => {
    await atViewport(PHONE, async () => {
      renderLessonPlayer({ lesson: buildLesson([checkWith(TIME_ZONES_MAP)]) });

      await expect
        .element(
          page
            .getByRole("figure", { name: TIME_ZONES_MAP.title })
            .getByRole("button", { name: "Leste" }),
        )
        .toBeVisible();

      const drawing = document.querySelector("[data-slot=map-drawing]")?.getBoundingClientRect();
      const legend = document.querySelector("[data-slot=map-legend]")?.getBoundingClientRect();

      expect(legend?.top).toBeGreaterThanOrEqual(drawing?.bottom ?? Infinity);
    });
  });
});
