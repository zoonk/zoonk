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
  personalize: (goalId: string) => `/start/${goalId}?tailor=true`,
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

function renderFirstLesson({
  planReady,
  questionsLater,
}: {
  planReady: boolean;
  questionsLater: boolean;
}) {
  const lesson = buildLesson([teachingStep("check")]);
  const local = localAdapters(lesson);

  const planReveal = {
    goalId: "goal-1",
    goalTitle: "Identify birds by their songs",
    planQuestions: questionsLater ? 2 : 0,
    planReady,
    questionsLater,
    testMinutes: null,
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

  it.each([true, false])(
    "ends a goal's first lesson on its steps and See plan, the plan ready: %s",
    async (planReady) => {
      renderFirstLesson({ planReady, questionsLater: false });

      await finishLesson();
      await page.getByRole("button", { name: /^Continue/u }).click();

      await expect.element(page.getByRole("heading", { name: "Lesson 1 done" })).toBeVisible();

      // The plan's own page shows it ready or being built, so no screen of the story says so.
      await expect
        .element(page.getByRole("link", { name: "See plan" }))
        .toHaveAttribute("href", "/start/goal-1");

      expect(page.getByRole("link", { name: "Personalize" }).elements()).toHaveLength(0);
      expect(page.getByText(/Your plan is ready|Building your plan/u).elements()).toHaveLength(0);
      expect(page.getByRole("link", { name: /^Next lesson/u }).elements()).toHaveLength(0);
    },
  );

  it("offers Personalize once after a first lesson played before the questions", async () => {
    renderFirstLesson({ planReady: true, questionsLater: true });

    await finishLesson();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect
      .element(page.getByRole("link", { name: "Personalize" }))
      .toHaveAttribute("href", "/start/goal-1?tailor=true");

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
