import { db, foundRow } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { brandFixture } from "@zoonk/testing/fixtures/products";
import { describe, expect, it } from "vitest";
import { getCourseGoalIds } from "../goals/_utils/find-course-goal";
import { setupPlayableLesson } from "./_test-utils/playable-lesson-setup";
import { completeLibraryLesson } from "./complete-library-lesson";
import { startLibraryLesson } from "./start-library-lesson";

const TIME_ZONE = "UTC";

/** One person studying the same lesson in a goal of their own and in goals of two companies. */
async function sharedLesson() {
  const [{ lesson, user }, company, harbor] = await Promise.all([
    setupPlayableLesson({ steps: ["hook", "explanation", "summary"] }),
    brandSiteFixture(),
    brandFixture(),
  ]);

  const paper = company.organization;
  const { course } = company.answer;

  const goalFor = async (organizationId: string | null) => {
    const goal = await goalFixture({ organizationId, primaryCourseId: course.id, userId: user.id });

    const plan = await planFixture({ goalId: goal.id });

    const item = await planItemFixture({ kind: "lesson", lessonId: lesson.id, planId: plan.id });

    return { goalId: goal.id, itemId: item.id };
  };

  const [own, withPaper, withHarbor] = await Promise.all([
    goalFor(null),
    goalFor(paper.id),
    goalFor(harbor.id),
  ]);

  await learningProfileFixture({ activeGoalId: own.goalId, userId: user.id });

  return { course, lesson, own, paper, user, withHarbor, withPaper };
}

async function start(lessonId: string, goalId?: string) {
  const outcome = await startLibraryLesson({ input: { goalId, timeZone: TIME_ZONE }, lessonId });

  if (outcome.status !== "started") {
    throw new Error(`Expected a started run, got ${outcome.status}`);
  }

  return db.query.learningEvents.findFirst({ where: { id: outcome.run.runId } }).then(foundRow);
}

async function finish(lessonId: string, runId: string) {
  await completeLibraryLesson({ input: { runId, timeZone: TIME_ZONE }, lessonId });
}

async function doneItems(itemIds: string[]) {
  const items = await db.query.planItems.findMany({
    columns: { id: true },
    where: { id: { in: [...itemIds] }, status: "done" },
  });

  return new Set(items.map((item) => item.id));
}

describe("a lesson studied with a company", () => {
  it("never resumes a run in another enrollment, and keeps resuming it in its own", async () => {
    const { lesson, own, withHarbor, withPaper } = await sharedLesson();

    const mine = await start(lesson.id, own.goalId);
    const paper = await start(lesson.id, withPaper.goalId);
    const harbor = await start(lesson.id, withHarbor.goalId);

    expect(new Set([mine.id, paper.id, harbor.id]).size).toBe(3);

    // Opened from no goal, it's the active goal's: the learner's own.
    await expect(start(lesson.id)).resolves.toMatchObject({ goalId: own.goalId, id: mine.id });

    await expect(start(lesson.id, withPaper.goalId)).resolves.toMatchObject({
      goalId: withPaper.goalId,
      id: paper.id,
    });

    await expect(
      db.query.learningEvents.findFirst({ where: { id: mine.id } }).then(foundRow),
    ).resolves.toMatchObject({ goalId: own.goalId });
  });

  it("credits no company for a lesson started in the learner's own goal", async () => {
    const { lesson, own, withHarbor, withPaper } = await sharedLesson();
    const run = await start(lesson.id, own.goalId);

    await finish(lesson.id, run.id);

    await expect(
      doneItems([own.itemId, withPaper.itemId, withHarbor.itemId]),
    ).resolves.toStrictEqual(new Set([own.itemId]));
  });

  it("credits a lesson started with a company to that company and the learner's own goal only", async () => {
    const { lesson, own, withHarbor, withPaper } = await sharedLesson();
    const run = await start(lesson.id, withPaper.goalId);

    await finish(lesson.id, run.id);

    await expect(
      doneItems([own.itemId, withPaper.itemId, withHarbor.itemId]),
    ).resolves.toStrictEqual(new Set([own.itemId, withPaper.itemId]));
  });

  it("finds the goal a course already has apart for each company and the learner", async () => {
    const { course, own, paper, user, withPaper } = await sharedLesson();

    const find = async (organizationId: string | null) => {
      const goals = await getCourseGoalIds(db, { organizationId, userId: user.id });
      return goals.get(course.id);
    };

    await expect(find(null)).resolves.toBe(own.goalId);
    await expect(find(paper.id)).resolves.toBe(withPaper.goalId);

    const stranger = await brandFixture();

    await expect(find(stranger.id)).resolves.toBeUndefined();
  });
});
