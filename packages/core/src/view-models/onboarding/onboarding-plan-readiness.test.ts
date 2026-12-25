import { db, eq, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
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
