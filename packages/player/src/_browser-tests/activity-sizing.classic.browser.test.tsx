import { FINE_SCAN_PLOT } from "@zoonk/testing/fixtures/plot-visuals";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, onTestFinished } from "vitest";
import { page } from "vitest/browser";
import { openActivity } from "../_test-utils/activity-player";
import { TestIntl } from "../_test-utils/render";
import { lessonPlayerElement, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { previewEntries } from "../preview/preview-catalog";
import { buildLesson } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";

function largeText() {
  document.documentElement.style.fontSize = "200%";

  onTestFinished(() => {
    document.documentElement.style.removeProperty("font-size");
  });
}

// Start before opening the step so a later resize or font measurement can't hide the first drawing.
function firstFrame(selector: string) {
  const { promise, resolve } = Promise.withResolvers<Element>();
  let frame = requestAnimationFrame(read);

  function read() {
    const drawing = document.querySelector(selector);

    if (drawing) {
      resolve(drawing);
    } else {
      frame = requestAnimationFrame(read);
    }
  }

  onTestFinished(() => cancelAnimationFrame(frame));
  return promise;
}

describe("lesson drawings with classic scrollbars", () => {
  it("keeps a tall diagram inside the lesson without a second page scrollbar", async () => {
    await page.viewport(390, 844);
    largeText();
    const first = firstFrame('[aria-label="Spots to label"]');
    openActivity({ template: "labeledDiagram" });
    const spots = await first;
    const lesson = spots.closest("main")!;

    expect(lesson.scrollHeight).toBeGreaterThan(lesson.clientHeight);
    expect(document.documentElement.scrollHeight).toBe(document.documentElement.clientHeight);
  });

  it("draws the geometry board to its actual width as soon as the question appears", async () => {
    await page.viewport(375, 812);
    const first = firstFrame('[data-slot="activity-canvas"] svg');
    openActivity({ template: "geometryBoard" });
    const drawing = await first;

    expect(drawing.getAttribute("viewBox")?.split(" ")[2]).toBe(
      String(drawing.parentElement?.clientWidth),
    );
  });

  it("leaves room for the plot, using the first frame's actual label widths", async () => {
    await page.viewport(360, 1100);
    largeText();
    const step = teachingStep("check");
    const lesson = buildLesson([{ ...step, content: { ...step.content, visual: FINE_SCAN_PLOT } }]);
    const player = <TestIntl>{lessonPlayerElement({ lesson })}</TestIntl>;
    const container = document.createElement("div");
    container.innerHTML = renderToString(player);

    expect(container.querySelector("figcaption")?.textContent).toBe(FINE_SCAN_PLOT.title);

    const first = firstFrame('[data-slot="plot-visual"] svg');
    document.body.append(container);
    const root = hydrateRoot(container, player);

    onTestFinished(() => {
      root.unmount();
      container.remove();
    });

    const drawing = await first;
    const bounds = drawing.getBoundingClientRect();

    const nameRight = Math.max(
      ...Array.from(
        drawing.querySelectorAll("tspan"),
        (line) => line.getBoundingClientRect().right,
      ),
    );

    const scale = bounds.width / Number(drawing.getAttribute("viewBox")?.split(" ")[2]);

    expect((bounds.right - nameRight) / scale).toBeLessThanOrEqual(8);
  });

  it("keeps Broad Street on the first map and clear of every pin at twice the text size", async () => {
    await page.viewport(320, 1100);
    largeText();
    const first = firstFrame('[data-slot="base-map"]');
    openActivity({ template: "mapExplorer" });
    const map = await first;
    const frame = map.getBoundingClientRect();
    const street = map.querySelector('[data-street-label="Broad Street"]')!;

    expect(getComputedStyle(street).visibility).toBe("visible");

    const label = street.getBoundingClientRect();

    expect(
      Math.min(
        label.left - frame.left,
        frame.right - label.right,
        label.top - frame.top,
        frame.bottom - label.bottom,
      ),
    ).toBeGreaterThan(3);

    const pins = map.querySelectorAll('[data-slot="map-pin"]');

    expect(pins).toHaveLength(3);

    for (const pin of pins) {
      const box = pin.getBoundingClientRect();

      expect(
        Math.max(
          label.left - box.right,
          box.left - label.right,
          label.top - box.bottom,
          box.top - label.bottom,
        ),
      ).toBeGreaterThan(0);
    }
  });

  it("shows the score with its whole title before the learner can choose an answer", async () => {
    await page.viewport(390, 844);
    largeText();
    const first = firstFrame('[data-slot="activity-canvas"]');
    openActivity({ template: "notationPlayer" });
    const board = await first;

    expect(
      board.querySelector(".abcjs-container svg")?.getBoundingClientRect().height,
    ).toBeGreaterThan(0);

    const title = page.getByText("Ode to Joy", { exact: true }).element().getBoundingClientRect();

    expect(title.bottom).toBeLessThanOrEqual(
      page.getByRole("radiogroup", { name: "Show the music as" }).element().getBoundingClientRect()
        .top,
    );
  });

  it.each([320, 360, 375, 390])(
    "lets a learner tap the full octave with a scrollbar at %i px",
    async (width) => {
      await page.viewport(width, 812);

      const chord = previewEntries.find(
        (entry) => entry.id === "activity-keyboardFretboard-byEarChoice",
      )!;

      renderLessonPlayer({ lesson: buildLesson([chord.screen("explore")]) });
      const piano = page.getByRole("group", { name: "Piano keys" });

      await expect.element(piano).toBeVisible();

      const keys = piano.getByRole("button").elements();

      expect(keys).toHaveLength(12);

      for (const key of keys) {
        key.scrollIntoView({ block: "center", inline: "center" });
        const { left, width: keyWidth, bottom, top } = key.getBoundingClientRect();
        const center = document.elementFromPoint(left + keyWidth / 2, (top + bottom) / 2);

        expect(center?.closest("button")).toBe(key);

        for (const offset of [-20, 20]) {
          const hit = document.elementFromPoint(left + keyWidth / 2 + offset, bottom - 12);

          expect(hit?.closest("button")).toBe(key);
        }
      }
    },
  );
});
