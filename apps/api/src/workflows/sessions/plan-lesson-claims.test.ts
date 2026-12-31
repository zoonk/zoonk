import { db, eq, matching, tables } from "@zoonk/db";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../../../../../packages/core/src/_test-utils/mock-session";
import { changeChapterLessons } from "../../../../../packages/core/src/plans/change-chapter-lessons";
import { getLanguageUnitView } from "../../../../../packages/core/src/view-models/language/get-language-unit-view";
import { getStartMock } from "../_test-utils/start-mock";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { sessionPreparationWorkflow } from "./session-preparation-workflow";

vi.mock("@zoonk/core/users/get-session", () => import("@/_test-utils/account-session"));

const FREE_LESSONS = 20;

async function unwrittenUnit() {
  const language = { language: "pt", targetLanguage: "en" };
  const unit = await libraryChapterFixture(language);

  await Promise.all(
    [0, 1, 2].map(async (position) => {
      const lesson = await libraryLessonFixture({ ...language, homeChapterId: unit.id });
      await chapterLessonFixture({ chapterId: unit.id, lessonId: lesson.id, position });
    }),
  );

  return unit;
}

/** A learner who finished their plan adds a unit, has its lessons prepared and takes it out again. */
async function addAndUndo({ goalId, userId }: { goalId: string; userId: string }) {
  const { id: chapterId } = await unwrittenUnit();

  async function change() {
    const view = await getLanguageUnitView({ chapterId, goalId });
    const quote = view.status === "ready" ? view.unit.lessonChange?.quote : undefined;

    await expect(
      changeChapterLessons({ chapterId, goalId, quote: quote ?? "" }),
    ).resolves.toStrictEqual({ status: "applied" });
  }

  await change();
  await sessionPreparationWorkflow({ goalId, lessonsAskedAt: null, userId });

  const started = getStartMock()
    .mock.calls.filter(([workflow]) => workflow === lessonContentWorkflow)
    .map(([, args]) => (args as Parameters<typeof lessonContentWorkflow>)[0].lessonId);

  await db
    .update(tables.lessons)
    .set({ contentStatus: "completed" })
    .where(matching.lessons({ id: { in: started } }));

  await change();

  return started.length;
}

describe("lessons a signed-in learner's plan changes have written", () => {
  it("writes a unit's lessons for a change of mind, and stops at the free plan's lessons", async () => {
    const { goal, plan, user } = await languageGoalFixture();
    mockSession(user.id);

    await db
      .update(tables.planItems)
      .set({ completedAt: new Date(), status: "done" })
      .where(eq(tables.planItems.planId, plan.id));

    const totals: number[] = [];

    for (let round = 0; round < 10; round += 1) {
      // oxlint-disable-next-line no-await-in-loop -- Each unit is added after the one before is undone.
      totals.push(await addAndUndo({ goalId: goal.id, userId: user.id }));
    }

    expect(totals.slice(0, 2)).toStrictEqual([3, 6]);
    expect(totals.at(-1)).toBe(FREE_LESSONS);
  });
});
