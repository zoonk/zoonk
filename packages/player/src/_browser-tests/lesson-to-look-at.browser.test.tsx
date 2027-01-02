import bikeGears from "@zoonk/core/fixtures/drawn-lessons/marchas-da-bicicleta.json";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "../_test-utils/render";
import { watchedProgram } from "../_test-utils/watched-program";
import { LessonScreenView } from "../lesson/lesson-screen-view";
import { drawnLesson } from "../preview/preview-drawn-lessons";
import { buildLesson } from "../preview/preview-lesson";
import { PreviewLink } from "../preview/preview-link";

const gears = drawnLesson(bikeGears);

const watched = gears.steps.find(
  (step) => step.kind === "explanation" && step.content.drawn?.kind === "watch",
);

const showProgram = (beat: number) => (
  <LessonScreenView
    beat={beat}
    lesson={buildLesson([watchedProgram])}
    linkComponent={PreviewLink}
  />
);

const why = () => page.getByText("The quotes only say");

describe(LessonScreenView, () => {
  it("runs a program when whoever shows it says so, and says why on the screen", async () => {
    const { rerender } = render(showProgram(0));

    await expect.element(page.getByText("Watch what the screen shows.")).toBeVisible();
    await expect.element(why()).not.toBeInTheDocument();

    rerender(showProgram(1));

    await expect.element(why()).toBeVisible();
    await expect.element(page.getByText("It showed Bom dia")).toBeVisible();
  });

  it("hides the answer again when its teacher goes back, though the board missed the screen between", async () => {
    if (!watched) {
      throw new Error("Expected a screen to watch.");
    }

    const show = (beat: number) => (
      <LessonScreenView
        beat={beat}
        lesson={{ ...gears, steps: [watched] }}
        linkComponent={PreviewLink}
      />
    );

    const { container, rerender } = render(show(0));
    const result = () => container.querySelector('[data-slot="board-result"]');

    await expect.poll(() => result()?.ariaHidden).toBe("true");

    rerender(show(1));

    await expect.poll(() => result()?.ariaHidden, { timeout: 8000 }).toBeNull();

    rerender(show(0));

    await expect.poll(() => result()?.ariaHidden).toBe("true");
  });
});
