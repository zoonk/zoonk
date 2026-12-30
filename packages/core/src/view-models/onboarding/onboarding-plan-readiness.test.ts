import { db, eq, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { endFollowUp, listFollowUps } from "../../follow-ups/follow-up-rows";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { planLibraryFixture, unplannedGoalFixture } from "../../plans/_test-utils/plan-library";
import { createSetUpGoalPlan } from "../../plans/_test-utils/set-up-plan";
import { getGoalPath } from "../../plans/get-goal-plan";
import { getPathOnboarding } from "./get-onboarding";

const BUILDING = { readingNotice: false, ready: false };
const READY = { readingNotice: false, ready: true };

async function setup() {
  const user = await userFixture();
  const library = await planLibraryFixture({ skills: [{ lessons: 2 }, { lessons: 2 }] });

  const { goal } = await unplannedGoalFixture({ planRevealedAt: null, userId: user.id });

  mockSession(user.id);

  return { goal, library };
}

async function readReadiness(goalId: string) {
  const view = await getPathOnboarding({ goalId });

  if (view.status !== "ready") {
    throw new Error(`Expected onboarding, got ${view.status}`);
  }

  return view.onboarding.planReadiness;
}

/** What setup reads, and the plan by itself. */
async function areReady(goalId: string) {
  const [{ ready }, path] = await Promise.all([readReadiness(goalId), getGoalPath(goalId)]);
  return [ready, path.status === "ready" && path.plan.ready];
}

describe("the onboarding view's plan readiness", () => {
  it("keeps a failed rebuild behind Try again rather than revealing its old graph", async () => {
    const { goal, library } = await setup();
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    await db
      .update(tables.plans)
      .set({ buildFailedAt: new Date() })
      .where(eq(tables.plans.goalId, goal.id));

    await db
      .insert(tables.followUps)
      .values({
        failedAt: new Date(),
        input: { goalId: goal.id },
        key: goal.id,
        kind: "rebuildGoalCurriculum",
        userId: goal.userId,
      });

    await expect(readReadiness(goal.id)).resolves.toStrictEqual(BUILDING);
    await expect(getGoalPath(goal.id)).resolves.toMatchObject({ plan: { ready: false } });
  });

  it("isn't ready until its first lesson is known, or nobody is outlining it", async () => {
    const user = await userFixture();

    const [course, library] = await Promise.all([
      courseFixture(),
      planLibraryFixture({ skills: [{ lessons: 0, size: 3 }, { lessons: 2 }] }),
    ]);

    const { goal } = await unplannedGoalFixture({
      planRevealedAt: null,
      primaryCourseId: course.id,
      userId: user.id,
    });

    mockSession(user.id);
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    vi.stubGlobal("zoonkOutlineRunReader", async () => true);

    await expect(areReady(goal.id)).resolves.toStrictEqual([false, false]);

    vi.stubGlobal("zoonkOutlineRunReader", async () => false);

    await expect(areReady(goal.id)).resolves.toStrictEqual([true, true]);

    vi.stubGlobal("zoonkOutlineRunReader", async () => true);

    const { id: openingLessonId } = await libraryLessonFixture({ contentStatus: "running" });
    await db.update(tables.goals).set({ openingLessonId }).where(eq(tables.goals.id, goal.id));

    await expect(areReady(goal.id)).resolves.toStrictEqual([true, true]);
  });

  it.each([
    ["already talks", { level: "conversational" }],
    ["finished their first chapter before", {}],
  ])(
    "isn't ready for a learner who %s until the plan's own first lesson is written",
    async (_, details) => {
      const [user, library, lesson] = await Promise.all([
        userFixture(),
        planLibraryFixture({ skills: [{ lessons: 2 }] }),
        libraryLessonFixture({ contentStatus: "running" }),
      ]);

      const { goal } = await unplannedGoalFixture({
        details,
        kind: "language",
        planRevealedAt: null,
        targetLanguage: "it",
        userId: user.id,
      });

      mockSession(user.id);
      await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

      await db
        .update(tables.goals)
        .set({ openingLessonId: lesson.id, openingSkill: null })
        .where(eq(tables.goals.id, goal.id));

      await expect(areReady(goal.id)).resolves.toStrictEqual([false, false]);

      await db
        .update(tables.lessons)
        .set({ contentStatus: "completed" })
        .where(eq(tables.lessons.id, lesson.id));

      await expect(areReady(goal.id)).resolves.toStrictEqual([true, true]);
    },
  );

  it("holds the old plan's reveal while its rebuild is owed or running", async () => {
    const { goal, library } = await setup();
    await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

    await expect(readReadiness(goal.id)).resolves.toStrictEqual(READY);

    await oweFollowUps({
      followUps: [{ input: { goalId: goal.id }, kind: "rebuildGoalCurriculum" }],
      userId: goal.userId,
    });

    await expect(readReadiness(goal.id)).resolves.toStrictEqual(BUILDING);

    await expect(getGoalPath(goal.id)).resolves.toMatchObject({
      plan: { ready: false },
      status: "ready",
    });

    const [owed] = await listFollowUps(goal.userId);
    await endFollowUp({ id: owed!.id, revision: owed!.revision });

    await expect(readReadiness(goal.id)).resolves.toStrictEqual(READY);

    await expect(getGoalPath(goal.id)).resolves.toMatchObject({
      plan: { ready: true },
      status: "ready",
    });
  });
});
