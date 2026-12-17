import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { atViewport } from "../_test-utils/browser-viewport";
import { buildAdapters, renderLessonPlayer, startedRun } from "../_test-utils/render-lesson-player";
import { buildLesson, localAdapters } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";

const ROUTES = {
  exit: "/chapter",
  exitTo: "chapter" as const,
  mistakes: "/mistakes",
  nextLesson: "/learn/next",
  seePlan: (goalId: string) => `/start/${goalId}`,
  signUp: "/login",
  upgrade: "/subscription",
};

async function finishLesson() {
  await page.getByRole("radio", { name: "Where the electron is most likely to be found" }).click();
  await page.getByRole("button", { name: /^Check/u }).click();
  await page.getByRole("button", { name: /^Continue/u }).click();

  await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
}

describe("a lesson's end", () => {
  it("gives the next lesson the main row on a phone after a first completion", async () => {
    await atViewport({ height: 844, width: 390 }, async () => {
      const lesson = buildLesson([teachingStep("check")]);

      renderLessonPlayer({
        adapters: buildAdapters(lesson, { startLesson: async () => startedRun({ replay: false }) }),
        lesson,
        routes: ROUTES,
      });

      await finishLesson();

      const next = page.getByRole("link", { name: /^Next lesson/u });
      const chapter = page.getByRole("link", { name: "Back to chapter" });
      const back = page.getByRole("button", { name: "Previous screen" });

      await expect.element(next).toHaveAttribute("href", "/learn/next");
      await expect.element(chapter).toBeVisible();

      await expect.element(back).not.toBeInTheDocument();

      const chapterBox = chapter.element().getBoundingClientRect();
      const nextBox = next.element().getBoundingClientRect();

      expect(chapterBox.top).toBe(nextBox.top);
      expect(chapterBox.right).toBeLessThan(nextBox.left);
      expect(nextBox.width).toBeGreaterThanOrEqual(chapterBox.width);

      expect(chapter.element().compareDocumentPosition(next.element())).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    });
  });

  it("ends a replay with one Continue back where it was opened", async () => {
    const lesson = buildLesson([teachingStep("check")]);

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { startLesson: async () => startedRun({ replay: true }) }),
      lesson,
      routes: ROUTES,
    });

    await finishLesson();

    await expect
      .element(page.getByRole("link", { name: /^Continue/u }))
      .toHaveAttribute("href", "/chapter");

    expect(page.getByRole("link", { name: /^Next lesson/u }).elements()).toHaveLength(0);
    expect(page.getByRole("link", { name: "Back to chapter" }).elements()).toHaveLength(0);
    expect(page.getByText("Back to chapter", { exact: true }).elements()).toHaveLength(0);
  });

  it("leads a goal's first lesson to the plan the learner hasn't seen yet", async () => {
    const lesson = buildLesson([teachingStep("check")]);
    const local = localAdapters(lesson);

    const planReveal = {
      goalId: "goal-1",
      goalTitle: "Identify birds by their songs",
      planReady: true,
    };

    renderLessonPlayer({
      adapters: buildAdapters(lesson, {
        completeLesson: async (input) => {
          const outcome = await local.completeLesson(input);

          return outcome.status === "completed"
            ? { ...outcome, completion: { ...outcome.completion, planReveal } }
            : outcome;
        },
        startLesson: async () => startedRun({ replay: false }),
      }),
      lesson,
      routes: ROUTES,
    });

    await finishLesson();

    // The ready plan is the reward itself: the story's last screen opens it, with no screen saying so.
    await expect
      .element(page.getByRole("link", { name: "See plan" }))
      .toHaveAttribute("href", "/start/goal-1");

    expect(page.getByText("Your plan is ready").elements()).toHaveLength(0);
    expect(page.getByRole("link", { name: /^Next lesson/u }).elements()).toHaveLength(0);
    expect(page.getByRole("link", { name: "Back to chapter" }).elements()).toHaveLength(0);
  });

  it("shows a plan still being built on its own last screen", async () => {
    const lesson = buildLesson([teachingStep("check")]);
    const local = localAdapters(lesson);

    const planReveal = {
      goalId: "goal-1",
      goalTitle: "Identify birds by their songs",
      planReady: false,
    };

    renderLessonPlayer({
      adapters: buildAdapters(lesson, {
        completeLesson: async (input) => {
          const outcome = await local.completeLesson(input);

          return outcome.status === "completed"
            ? { ...outcome, completion: { ...outcome.completion, planReveal } }
            : outcome;
        },
        startLesson: async () => startedRun({ replay: false }),
      }),
      lesson,
      routes: ROUTES,
    });

    await finishLesson();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByText("Building your plan")).toBeVisible();

    await expect
      .element(page.getByRole("link", { name: "See plan" }))
      .toHaveAttribute("href", "/start/goal-1");
  });

  it("goes back to the lesson's result after Not now on its only offer", async () => {
    const lesson = buildLesson([teachingStep("check")]);
    const local = localAdapters(lesson);
    const placementOffer = { goalId: "goal-1", kind: "quick" as const };

    renderLessonPlayer({
      adapters: buildAdapters(lesson, {
        completeLesson: async (input) => {
          const outcome = await local.completeLesson(input);

          return outcome.status === "completed"
            ? { ...outcome, completion: { ...outcome.completion, placementOffer } }
            : outcome;
        },
        startLesson: async () => startedRun({ replay: false }),
      }),
      lesson,
      routes: { ...ROUTES, checkLevel: () => "/level-check" },
    });

    await finishLesson();
    await page.getByRole("button", { name: /^Continue/u }).click();
    await page.getByRole("button", { name: "Not now" }).click();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
    expect(page.getByRole("link", { name: "Take the test" }).elements()).toHaveLength(0);

    await expect
      .element(page.getByRole("link", { name: /^Next lesson/u }))
      .toHaveAttribute("href", "/learn/next");
  });
});
