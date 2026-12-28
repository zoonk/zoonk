import { db, eq, tables } from "@zoonk/db";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { NEW_ATTEMPT_COST_MICROS, getDailySpendBudgetMicros } from "../entitlements/limits";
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
      getGoalGenerationAccess({ goalId: goal.id, researchId: "research" }),
    ).resolves.toMatchObject({ goal: { id: goal.id }, status: "ready" });

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, user.id)),
    ).resolves.toBe(0);
  });

  it("claims what fitting a built plan to newer research costs, up to the free plan's cap", async () => {
    freezeClock();

    const { goal, user } = await learnerGoal({ built: true });

    const ask = () => getGoalGenerationAccess({ goalId: goal.id, researchId: "research" });

    // Sent twice at once, they start one run.
    await expect(Promise.all([ask(), ask()])).resolves.toMatchObject([
      { status: "ready" },
      { status: "ready" },
    ]);

    await expect(
      db.query.usageRecords.findMany({
        columns: { costMicros: true, kind: true },
        where: { userId: user.id },
      }),
    ).resolves.toStrictEqual([{ costMicros: NEW_ATTEMPT_COST_MICROS.build, kind: "assist" }]);

    await usageRecordsFixture({ count: 99, kind: "assist", userId: user.id });

    await db
      .update(tables.goals)
      .set({ generationRunId: "reconciled" })
      .where(eq(tables.goals.id, goal.id));

    await expect(
      getGoalGenerationAccess({ goalId: goal.id, researchId: "research" }),
    ).resolves.toStrictEqual({
      limit: { limit: 100, period: "day", resource: "assist", tier: "free" },
      status: "limitReached",
    });

    await expect(getGoalGenerationAccess({ goalId: goal.id })).resolves.toMatchObject({
      status: "ready",
    });
  });

  it.each([
    ["learn", NEW_ATTEMPT_COST_MICROS.build],
    ["explain", NEW_ATTEMPT_COST_MICROS.explanation],
  ] as const)(
    "pays once for each %s run after one that failed, and stops at the day's budget",
    async (kind, costMicros) => {
      freezeClock();

      const user = await userFixture();
      const goal = await goalFixture({ kind, userId: user.id });
      const plan = await planFixture({ generatedAt: null, goalId: goal.id });
      mockSession(user.id);

      const failAt = (minute: number) =>
        db
          .update(tables.plans)
          .set({ buildFailedAt: new Date(Date.UTC(2026, 0, 1, 0, minute)) })
          .where(eq(tables.plans.id, plan.id));

      const ask = () => getGoalGenerationAccess({ goalId: goal.id });

      await ask();
      await failAt(1);
      await Promise.all([ask(), ask()]);
      await failAt(2);
      await ask();

      const records = await db.query.usageRecords.findMany({ where: { userId: user.id } });

      expect(records.map((record) => record.costMicros)).toStrictEqual([costMicros, costMicros]);

      await usageRecordsFixture({
        costMicros: getDailySpendBudgetMicros("free") - costMicros * 2,
        count: 1,
        kind: "upload",
        userId: user.id,
      });

      await expect(ask()).resolves.toMatchObject({ status: "ready" });

      await failAt(3);

      await expect(ask()).resolves.toMatchObject({
        limit: { resource: "aiSpend" },
        status: "limitReached",
      });
    },
  );

  it("continues a saved plan whose run failed without paying for another build", async () => {
    const { goal, user } = await learnerGoal({ built: false });

    await db
      .update(tables.plans)
      .set({ buildFailedAt: new Date(), graph: { skills: plannedSkills([await skillFixture()]) } })
      .where(eq(tables.plans.goalId, goal.id));

    await expect(getGoalGenerationAccess({ goalId: goal.id })).resolves.toMatchObject({
      status: "ready",
    });

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, user.id)),
    ).resolves.toBe(0);
  });

  it("keeps another learner's goal hidden", async () => {
    const { goal } = await learnerGoal({ built: true });
    await signInLearner();

    await expect(
      getGoalGenerationAccess({ goalId: goal.id, researchId: "research" }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
