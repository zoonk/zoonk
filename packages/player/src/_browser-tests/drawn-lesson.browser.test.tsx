import bikeGears from "@zoonk/core/fixtures/drawn-lessons/marchas-da-bicicleta.json";
import { type LessonPlaceInput } from "@zoonk/core/lesson-player/lesson-place-contract";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { commands, page, userEvent } from "vitest/browser";
import { pressOnPage } from "../_test-utils/activity-player";
import { next, verdictLine } from "../_test-utils/check-answers";
import { DEVICE_DEFAULTS } from "../_test-utils/device-media";
import { dragLesson } from "../_test-utils/drag-lesson";
import {
  buildAdapters,
  lessonPlace,
  renderLessonPlayer,
} from "../_test-utils/render-lesson-player";
import { type LessonPlayerAdapters } from "../lesson/lesson-player-types";
import { drawnLesson } from "../preview/preview-drawn-lessons";
import { buildLesson } from "../preview/preview-lesson";

const gears = drawnLesson(bikeGears);

function gearsFrom(position: number, end?: number) {
  const { drawing, language, steps, title } = gears;
  return buildLesson(steps.slice(position, end), { drawing, language, title });
}

const WATCH = 5;
const TRY = 9;
const BOARD = 13;

function button(name: RegExp | string) {
  return page.getByRole("button", { name });
}

const pedal = () => button("Dar uma pedalada");
const heading = (name: string) => page.getByRole("heading", { name });

function ending(name: string) {
  return page.getByRole("button", { name: new RegExp(`^${name}`, "u") });
}

function boardLesson() {
  const lesson = gearsFrom(BOARD);
  const checkStep = vi.fn<LessonPlayerAdapters["checkStep"]>(buildAdapters(lesson).checkStep);
  return { checkStep, lesson };
}

/** Opens a lesson. What it returns leaves it and opens it again on another device, with the place the server kept. */
function playAndLeave(
  lesson: ReturnType<typeof gearsFrom>,
  adapters?: Partial<LessonPlayerAdapters>,
) {
  const updateLessonPlace = vi.fn(async (_input: LessonPlaceInput) => ({
    status: "updated" as const,
  }));

  const all = buildAdapters(lesson, { ...adapters, updateLessonPlace });
  const { unmount } = renderLessonPlayer({ adapters: all, lesson });

  return () => {
    unmount();
    localStorage.clear();
    const place = updateLessonPlace.mock.lastCall?.[0].place;
    renderLessonPlayer({ adapters: all, lesson, place });
  };
}

describe("a lesson on its drawing", () => {
  beforeEach(() => commands.emulateMedia({ reducedMotion: "reduce" }));

  afterEach(() => commands.emulateMedia(DEVICE_DEFAULTS));

  it("ends what it's for with the learner's own example, written from their first action", async () => {
    const lesson = gearsFrom(0, WATCH);
    const uses = lesson.steps[1];
    const line = "Quando você pedala até a padaria, a ladeira pede uma marcha mais leve.";
    const lines = { written: false };

    const requestExampleLine = vi.fn<NonNullable<LessonPlayerAdapters["requestExampleLine"]>>(
      async () => {
        lines.written = true;
        return { line };
      },
    );

    renderLessonPlayer({
      adapters: buildAdapters(lesson, {
        getExampleLine: async () => ({ line: lines.written ? line : null }),
        requestExampleLine,
      }),
      lesson,
    });

    await button("Continue").click();

    await expect.element(page.getByRole("listitem").last()).toHaveTextContent(line);
    await expect.element(page.getByRole("img", { name: "Your example" })).toBeVisible();
    expect(requestExampleLine).toHaveBeenCalledExactlyOnceWith({ stepId: uses?.id });
  });

  it("keeps a drawing played when the lesson's start fails and the learner comes back", async () => {
    const lesson = gearsFrom(WATCH);
    const failing = Promise.withResolvers<{ reason: "failed" }>();

    const adapters = buildAdapters(lesson, {
      startLesson: () => failing.promise,
      updateLessonPlace: async () => ({ status: "updated" }),
    });

    const left = renderLessonPlayer({ adapters, lesson });
    await pedal().click();

    await expect.element(button("Continue")).toBeVisible();

    failing.resolve({ reason: "failed" });

    await expect.element(button("Try again")).toBeVisible();

    left.unmount();
    renderLessonPlayer({ adapters, lesson });

    await expect.element(button("Continue")).toBeVisible();

    localStorage.clear();
  });

  it("goes on from a watch only once it was played, and shows it finished on the way back", async () => {
    renderLessonPlayer({ lesson: gearsFrom(WATCH) });

    await expect.element(heading("Uma pedalada na subida")).toBeVisible();
    await expect.element(button("Continue")).not.toBeInTheDocument();

    await pressOnPage("ArrowRight");

    await expect.element(heading("Uma pedalada na subida")).toBeVisible();

    await pedal().click();

    await expect.element(verdictLine("Subida pesada")).toBeVisible();

    await next();

    await expect.element(heading("E com uma maior atrás?")).toBeVisible();

    await button("Previous screen").click();

    await expect.element(verdictLine("Subida pesada")).toBeVisible();
    await expect.element(button("See it again")).toBeVisible();
    await expect.element(button("Continue")).toBeEnabled();
  });

  it("opens where it was left, with what was passed finished", async () => {
    const lesson = gearsFrom(WATCH);
    const [, second] = lesson.steps;

    renderLessonPlayer({ lesson, place: lessonPlace({ stepId: second?.id ?? "" }) });

    await expect.element(heading("E com uma maior atrás?")).toBeVisible();
    await expect.element(pedal()).toBeVisible();

    await button("Previous screen").click();

    await expect.element(verdictLine("Subida pesada")).toBeVisible();
    await expect.element(button("Continue")).toBeEnabled();
  });

  it("answers a try by where it was left: a miss it can try again, then what works", async () => {
    renderLessonPlayer({ lesson: gearsFrom(TRY) });

    await pedal().click();

    await expect.element(verdictLine("Passou dos 30 cm")).toBeVisible();
    await expect.element(button("Continue")).not.toBeInTheDocument();

    await button("Usar atrás a engrenagem de 24 dentes").click();

    await expect.element(verdictLine("Passou dos 30 cm")).not.toBeInTheDocument();

    await pedal().click();

    await expect.element(verdictLine("Longe, e dentro do limite")).toBeVisible();

    await next();

    await expect.element(page.getByText("suas pernas estão girando demais")).toBeVisible();
  });

  it("tells a screen reader how a try came out only once it has played", async () => {
    const lesson = gearsFrom(TRY);
    const [step] = lesson.steps;
    const drawn = step?.kind === "explanation" ? step.content.drawn : undefined;
    const start = drawn?.kind === "try" ? drawn.start : -1;
    const drawing = page.getByRole("img", { name: lesson.drawing?.places[start]?.label });

    renderLessonPlayer({ lesson });

    await expect.element(pedal()).toBeVisible();
    await expect.element(drawing).not.toBeInTheDocument();

    await pedal().click();

    await expect.element(drawing).toBeVisible();
  });

  it("moves with the arrow keys, and says what no other answer is for", async () => {
    renderLessonPlayer({ lesson: dragLesson() });
    const ball = page.getByRole("slider", { name: "Move the ball" });

    await button("Let go").click();

    await expect.element(verdictLine("Still there")).toBeVisible();

    ball.element().focus();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");

    await expect.element(ball).toHaveAttribute("aria-valuetext", "On the right");

    await button("Let go").click();

    await expect.element(verdictLine("There it is")).toBeVisible();
    await expect.element(button("Continue")).toBeEnabled();
  });

  it("puts each situation in its place, sends the first taps and never asks it again", async () => {
    const { checkStep, lesson } = boardLesson();
    const completion = vi.fn(() => <h2>Done</h2>);

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { checkStep }),
      lesson,
      slots: { completion },
    });

    await ending("Subida pesada").click();

    await expect
      .element(page.getByText("Com poucos dentes atrás, a roda gira").first())
      .toBeVisible();

    await expect.element(button("Continue")).toBeDisabled();

    await ending("Rende").click();
    await ending("Subida pesada").click();
    await ending("Gira muito").click();
    await ending("Subida leve").click();

    await expect.element(verdictLine("Everything’s in place")).toBeVisible();
    await expect.poll(() => checkStep.mock.calls.length).toBe(1);

    expect(checkStep.mock.calls[0]?.[0].answer).toStrictEqual({
      answer: {
        kind: "assignment",
        pairs: {
          "situation-1": "ending-1",
          "situation-2": "ending-1",
          "situation-3": "ending-3",
          "situation-4": "ending-2",
        },
      },
      kind: "activity",
    });

    await next();

    await expect.element(heading("Done")).toBeVisible();

    expect(completion).toHaveBeenLastCalledWith(
      expect.objectContaining({ correctCount: 3, incorrectCount: 1 }),
    );
  });

  it("counts each situation in the lesson's progress as it lands", async () => {
    const { lesson } = boardLesson();
    renderLessonPlayer({ lesson });
    const progress = page.getByRole("progressbar", { name: "Lesson progress" });

    await expect.element(progress).toHaveAttribute("aria-valuenow", "0");

    await ending("Subida pesada").click();

    await expect.element(progress).toHaveAttribute("aria-valuenow", "0");

    await ending("Rende").click();

    await expect.element(progress).toHaveAttribute("aria-valuenow", "25");
  });

  it("opens on the same situation after leaving halfway, with the first miss still counted", async () => {
    const { checkStep, lesson } = boardLesson();

    const comeBack = playAndLeave(lesson, { checkStep });

    await ending("Subida pesada").click();
    await ending("Rende").click();
    await ending("Subida pesada").click();
    comeBack();

    await ending("Gira muito").click();
    await ending("Subida leve").click();

    await expect
      .poll(() => checkStep.mock.lastCall?.[0].answer)
      .toMatchObject({
        answer: { pairs: { "situation-1": "ending-1", "situation-4": "ending-2" } },
      });
  });

  it("asks only the last situation again when its answer never got saved", async () => {
    const { checkStep, lesson } = boardLesson();

    const firstTaps = {
      "situation-1": "ending-1",
      "situation-2": "ending-1",
      "situation-3": "ending-3",
      "situation-4": "ending-2",
    };

    const board = JSON.stringify({ firstTaps, landed: 4, tried: [] });

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { checkStep }),
      lesson,
      place: lessonPlace({
        draft: { answer: null, revision: 5, shown: 0, work: { board } },

        stepId: lesson.steps[0]?.id ?? "",
        view: "exercise",
      }),
    });

    await expect
      .element(page.getByRole("progressbar", { name: "Lesson progress" }))
      .toHaveAttribute("aria-valuenow", "75");

    await ending("Subida leve").click();

    await expect
      .poll(() => checkStep.mock.lastCall?.[0].answer)
      .toMatchObject({ answer: { pairs: firstTaps } });
  });

  it("opens a watch that was played as finished, though nobody went on yet", async () => {
    const lesson = gearsFrom(WATCH);

    const comeBack = playAndLeave(lesson);
    await pedal().click();

    await expect.element(verdictLine("Subida pesada")).toBeVisible();

    comeBack();

    await expect.element(verdictLine("Subida pesada")).toBeVisible();
    await expect.element(button("Continue")).toBeEnabled();
  });
});
