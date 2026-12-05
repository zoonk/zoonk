import { LITERACY_MAP, TIME_ZONES_MAP } from "@zoonk/testing/fixtures/map-visuals";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { atViewport } from "../_test-utils/browser-viewport";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { regionsCheckContent } from "../preview/preview-maps";
import { contentStep, explanationStep } from "../preview/preview-steps";

const PHONE = { height: 812, width: 375 };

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

describe("thematic maps", () => {
  it("lists the legend lowest range first and shows a class's states when its entry is pressed", async () => {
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

    await expect.element(states.getByText("Alagoas")).toBeVisible();
    await expect.element(states.getByText("17.7%")).toBeVisible();
    await expect.element(states.getByText("Bahia")).not.toBeInTheDocument();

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

  it("picks the Federal District from a tap beside it", async () => {
    renderLessonPlayer({ lesson: buildLesson([explanationWith(LITERACY_MAP)]) });

    await expect.element(legendButton("Até 5%")).toBeVisible();

    const district = document
      .querySelector<SVGPathElement>('[data-slot=map-drawing] path[data-region="BR-DF"]')
      ?.getBoundingClientRect();

    const drawing = document.querySelector("[data-slot=map-drawing]");

    if (!district || !drawing) {
      throw new Error("The map draws no Federal District.");
    }

    const beside = { x: district.right + 6, y: district.top + district.height / 2 };
    const under = document.elementFromPoint(beside.x, beside.y);

    expect(under instanceof SVGElement ? under.dataset.region : undefined).not.toBe("BR-DF");

    drawing.dispatchEvent(
      new MouseEvent("click", { bubbles: true, clientX: beside.x, clientY: beside.y }),
    );

    await expect.poll(() => readout()?.textContent).toBe("Distrito Federal2.8%");
  });

  it("keeps a question's legend beside a tall map on a phone, under it with large text, and never answers from the legend", async () => {
    await atViewport(PHONE, async () => {
      renderLessonPlayer({ lesson: buildLesson([checkWith(LITERACY_MAP)]) });

      await expect.element(legendButton("Até 5%")).toBeVisible();

      const drawing = document.querySelector("[data-slot=map-drawing]")?.getBoundingClientRect();
      const legend = document.querySelector("[data-slot=map-legend]")?.getBoundingClientRect();

      expect(legend?.left).toBeGreaterThanOrEqual(drawing?.right ?? Infinity);

      await legendButton("Mais de 15%").click();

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
