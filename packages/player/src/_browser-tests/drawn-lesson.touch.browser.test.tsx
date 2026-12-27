import bikeGears from "@zoonk/core/fixtures/drawn-lessons/marchas-da-bicicleta.json";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { commands, page } from "vitest/browser";
import { verdictLine } from "../_test-utils/check-answers";
import { DEVICE_DEFAULTS } from "../_test-utils/device-media";
import { dragLesson } from "../_test-utils/drag-lesson";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { swipeFrom, tap } from "../_test-utils/touch-screen";
import { drawnLesson } from "../preview/preview-drawn-lessons";
import { buildLesson } from "../preview/preview-lesson";

const WATCH = 5;
const SWIPE_PX = 160;
/** Between two of the ball's stops, as wide as the drawing is on this screen. */
const STOP_PX = 115;

const ball = () => page.getByRole("slider", { name: "Move the ball" });

describe("a drawn lesson under a finger", () => {
  beforeEach(() => commands.emulateMedia({ reducedMotion: "reduce" }));

  afterEach(() => commands.emulateMedia(DEVICE_DEFAULTS));

  it("follows the finger to the nearest stop, where letting go is the try", async () => {
    renderLessonPlayer({ lesson: dragLesson() });

    await expect.element(ball()).toBeInViewport();

    await swipeFrom(ball(), { x: STOP_PX });

    await expect.element(verdictLine("Half way")).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Continue" })).toBeDisabled();

    await swipeFrom(ball(), { x: STOP_PX });

    await expect.element(verdictLine("There it is")).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Continue" })).toBeEnabled();
  });

  it("says nothing of a try that's only half made", async () => {
    renderLessonPlayer({ lesson: dragLesson({ takesTwoTouches: true }) });

    await swipeFrom(ball(), { x: STOP_PX });

    await expect.element(ball()).toHaveAttribute("aria-valuetext", "In the middle");
    await expect.element(verdictLine("Half way")).not.toBeInTheDocument();

    await swipeFrom(ball(), { x: STOP_PX });

    await expect.element(verdictLine("There it is")).toBeVisible();
  });

  it("swipes past a watch only once it was played", async () => {
    const { drawing, steps } = drawnLesson(bikeGears);
    renderLessonPlayer({ lesson: buildLesson(steps.slice(WATCH), { drawing }) });
    const words = page.getByText("Olhe a bicicleta e quanto ela sobe.");

    await swipeFrom(words, { x: -SWIPE_PX });

    await expect.element(words).toBeVisible();

    await tap(page.getByRole("button", { name: "Dar uma pedalada" }));

    await expect.element(verdictLine("Subida pesada")).toBeVisible();

    await swipeFrom(words, { x: -SWIPE_PX });

    await expect
      .element(page.getByRole("heading", { name: "E com uma maior atrás?" }))
      .toBeVisible();
  });
});
