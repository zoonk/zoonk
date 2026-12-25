import { db, eq, matching, tables } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { getGoalGenerationAccess } from "./goal-generation-access";

async function learnerGoal({ built }: { built: boolean }) {
  const user = await userFixture();
  const goal = await goalFixture({ userId: user.id });
  await planFixture({ generatedAt: built ? new Date() : null, goalId: goal.id });
  mockSession(user.id);
  return { goal, user };
}

describe(getGoalGenerationAccess, () => {
  it("starts a goal's first run with its research without counting it: the goal was claimed", async () => {
    const { goal, user } = await learnerGoal({ built: false });

    await expect(
      getGoalGenerationAccess({ goalId: goal.id, withResearch: true }),
    ).resolves.toMatchObject({ goal: { id: goal.id }, status: "ready" });

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, user.id)),
    ).resolves.toBe(0);
  });

  it("counts reconciling a built plan with newer research as small AI help, up to the free plan's cap", async () => {
    freezeClock();

    const { goal, user } = await learnerGoal({ built: true });

    await expect(
      getGoalGenerationAccess({ goalId: goal.id, withResearch: true }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(
      db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId: user.id })),
    ).resolves.toBe(1);

    await usageRecordsFixture({ count: 99, kind: "assist", userId: user.id });

    await expect(
      getGoalGenerationAccess({ goalId: goal.id, withResearch: true }),
    ).resolves.toStrictEqual({
      limit: { limit: 100, period: "day", resource: "assist", tier: "free" },
      status: "limitReached",
    });

    await expect(getGoalGenerationAccess({ goalId: goal.id })).resolves.toMatchObject({
      status: "ready",
    });
  });

  it("keeps another learner's goal hidden", async () => {
    const { goal } = await learnerGoal({ built: true });
    await signInLearner();

    await expect(
      getGoalGenerationAccess({ goalId: goal.id, withResearch: true }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
