import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { press } from "../_test-utils/activity-player";
import { atViewport } from "../_test-utils/browser-viewport";
import { onDevice } from "../_test-utils/device-media";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { explanationStep, inlineImage, teachingStep } from "../preview/preview-steps";

const PHONE = { height: 812, width: 375 };

const LOBES = {
  alt: "The brain from the side with its four lobes labeled",
  text: "Your brain has four **lobes**. Each one does a different job.",
  title: "Four lobes",
};

function pictured({ alt, text, title }: typeof LOBES) {
  return {
    ...explanationStep({ image: { alt, prompt: alt }, text, title }),
    image: inlineImage({ alt }),
  };
}

function shownScreen(): HTMLElement {
  const screen = document.querySelector("[data-slot='lesson-screen']");

  if (!(screen instanceof HTMLElement)) {
    throw new TypeError("No lesson screen is showing.");
  }

  return screen;
}

describe("lessons that read like stories", () => {
  it("turns reading screens with the arrow keys, sliding each new one in", async () => {
    await atViewport(PHONE, async () => {
      const lesson = buildLesson([
        pictured(LOBES),
        explanationStep({ text: "The frontal lobe plans what you do.", title: "The frontal lobe" }),
      ]);

      renderLessonPlayer({ lesson });

      await expect.element(page.getByRole("heading", { name: LOBES.title })).toBeVisible();
      expect(shownScreen().getAnimations()).toHaveLength(0);

      await press("ArrowRight");

      await expect.element(page.getByRole("heading", { name: "The frontal lobe" })).toBeVisible();
      expect(shownScreen().dataset.turn).toBe("forward");
      expect(getComputedStyle(shownScreen()).animationName).not.toBe("none");

      await press("ArrowLeft");

      await expect.element(page.getByRole("heading", { name: LOBES.title })).toBeVisible();
      expect(shownScreen().dataset.turn).toBe("back");
      expect(getComputedStyle(shownScreen()).animationName).not.toBe("none");
    });
  });

  it("shows a new screen in place when the device asks for reduced motion", async () => {
    await onDevice({ reducedMotion: "reduce" }, async () => {
      const lesson = buildLesson([pictured(LOBES), teachingStep("explanation")]);
      renderLessonPlayer({ lesson });

      await press("ArrowRight");

      await expect
        .element(page.getByRole("heading", { name: LOBES.title }))
        .not.toBeInTheDocument();

      expect(getComputedStyle(shownScreen()).animationName).toBe("none");
    });
  });

  it("starts every screen at its top, even after the one before was read to its end", async () => {
    await atViewport(PHONE, async () => {
      const text = Array.from(
        { length: 14 },
        (_, index) => `Sentence ${index + 1} adds one more detail about the brain.`,
      ).join(" ");

      const long = pictured({
        alt: "The brain's two halves seen from above",
        text,
        title: "A long read",
      });

      const next = pictured({ ...LOBES, text: `${LOBES.text} ${text}`.slice(0, 1100) });
      renderLessonPlayer({ lesson: buildLesson([long, next]) });

      const scroller = page.getByRole("main", { name: "Lesson content" }).element();

      await expect.element(page.getByRole("heading", { name: "A long read" })).toBeVisible();

      scroller.scrollTo({ top: scroller.scrollHeight });

      await expect.poll(() => scroller.scrollTop).toBeGreaterThan(0);

      await press("ArrowRight");

      await expect.element(page.getByRole("img", { name: LOBES.alt })).toBeInViewport();
      expect(scroller.scrollTop).toBe(0);
    });
  });
});
