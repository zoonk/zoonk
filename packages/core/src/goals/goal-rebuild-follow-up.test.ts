import { db, eq, foundRow, sql, tables } from "@zoonk/db";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, describe, expect, it, vi } from "vitest";
import { listOwed } from "../_test-utils/follow-ups";
import { useIsolatedBudgetDay } from "../_test-utils/isolated-budget-day";
import {
  LEARNER_LOCK,
  holdLearnerLock,
  waitForBlockedStatement,
} from "../_test-utils/learner-lock";
import { mockSession } from "../_test-utils/mock-session";
import { getDailySpendBudgetMicros, getEstimatedCostMicros } from "../entitlements/limits";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { getGoalGenerationAccess } from "../lookahead/goal-generation-access";
import { loadGoalRebuild } from "./_utils/goal-country-views";
import { admitGoalRebuild } from "./admit-goal-rebuild";
import {
  finishGoalRebuild,
  isGoalRebuildOwed,
  recordGoalRebuildSaved,
} from "./goal-rebuild-follow-up";

async function savedGoal() {
  const user = await userFixture();
  const skill = await skillFixture();

  const goal = await goalFixture({
    generationRunId: "current-run",
    planRevealedAt: null,
    userId: user.id,
  });

  await planFixture({ goalId: goal.id, graph: { skills: plannedSkills([skill]) } });

  mockSession(user.id);
  return { goal, user };
}

describe("a goal rebuild's owed work", () => {
  it("pays for a revision once and checks the budget again for the next revision", async () => {
    const { goal, user } = await savedGoal();

    await db
      .update(tables.goals)
      .set({ planRevealedAt: new Date() })
      .where(eq(tables.goals.id, goal.id));

    const row = foundRow(
      await db
        .insert(tables.followUps)
        .values({
          input: { goalId: goal.id },
          key: goal.id,
          kind: "rebuildGoalCurriculum",
          userId: user.id,
        })
        .returning(),
    );

    const request = { followUp: row, goalId: goal.id };

    const [first, retry] = await Promise.all([
      admitGoalRebuild(request),
      admitGoalRebuild(request),
    ]);

    expect(first).toMatchObject({ graphSaved: false });
    expect(retry).toStrictEqual(first);

    await expect(
      db.query.usageRecords.findMany({ where: { userId: user.id } }),
    ).resolves.toMatchObject([
      { costMicros: getEstimatedCostMicros({ generated: true, kind: "goal" }), kind: "assist" },
    ]);

    await usageRecordsFixture({
      costMicros: getDailySpendBudgetMicros("free"),
      count: 1,
      kind: "upload",
      userId: user.id,
    });

    await expect(admitGoalRebuild(request)).resolves.toStrictEqual(first);

    const next = foundRow(
      await db
        .update(tables.followUps)
        .set({ input: { goalId: goal.id }, revision: sql`${tables.followUps.revision} + 1` })
        .where(eq(tables.followUps.id, row.id))
        .returning(),
    );

    await expect(admitGoalRebuild(request)).resolves.toBeNull();
    await expect(admitGoalRebuild({ ...request, followUp: next })).resolves.toBeNull();

    await expect(db.query.followUps.findFirst({ where: { id: row.id } })).resolves.toMatchObject({
      failedAt: expect.any(Date),
    });

    await expect(loadGoalRebuild(goal)).resolves.toBe("limitReached");
  });

  it.each([false, true])(
    "does not owe a graph for a healthy plan (revealed: %s)",
    async (revealed) => {
      const { goal, user } = await savedGoal();

      await db
        .update(tables.goals)
        .set({ planRevealedAt: revealed ? new Date() : null })
        .where(eq(tables.goals.id, goal.id));

      await getGoalGenerationAccess({ goalId: goal.id });

      await expect(listOwed(user.id)).resolves.toStrictEqual([]);
    },
  );

  it("coalesces simultaneous retry taps into the same row and revision", async () => {
    const { goal, user } = await savedGoal();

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
        userId: user.id,
      });

    const held = holdLearnerLock({ userId: user.id });
    const pid = await held.pid;

    const requests = Promise.all([
      getGoalGenerationAccess({ goalId: goal.id }),
      getGoalGenerationAccess({ goalId: goal.id }),
    ]);

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK, 2);
    } finally {
      held.release();
      await held.done;
    }

    const [first, second] = await requests;

    expect(first).toStrictEqual(second);

    await expect(listOwed(user.id)).resolves.toStrictEqual([
      { input: { goalId: goal.id }, key: goal.id, kind: "rebuildGoalCurriculum" },
    ]);

    await expect(
      db.query.followUps.findFirst({ where: { userId: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ failedAt: null, revision: 1 });
  });

  it.each(["unsaved", "saved", "revealed"])(
    "keeps an unsaved failed graph owed even after reveal (state: %s)",
    async (state) => {
      const { goal, user } = await savedGoal();

      if (state === "revealed") {
        await db
          .update(tables.goals)
          .set({ planRevealedAt: new Date() })
          .where(eq(tables.goals.id, goal.id));
      }

      await oweFollowUps({
        followUps: [{ input: { goalId: goal.id }, kind: "rebuildGoalCurriculum" }],
        userId: user.id,
      });

      const owed = foundRow(await db.query.followUps.findFirst({ where: { userId: user.id } }));

      if (state === "saved") {
        await recordGoalRebuildSaved({ followUp: owed, goalId: goal.id });
      }

      await finishGoalRebuild({
        failed: true,
        followUp: owed,
        generationId: goal.generationRunId!,
        goalId: goal.id,
      });

      const row = await db.query.followUps.findFirst({ where: { id: owed.id } });
      const failedRow = expect.objectContaining({ failedAt: expect.any(Date) });

      expect(row).toStrictEqual(state === "saved" ? undefined : failedRow);
    },
  );

  it("keeps an existing rebuild ask even before its first graph is saved", async () => {
    const { goal, user } = await savedGoal();
    await db.update(tables.plans).set({ graph: {} }).where(eq(tables.plans.goalId, goal.id));

    await oweFollowUps({
      followUps: [{ input: { goalId: goal.id }, kind: "rebuildGoalCurriculum" }],
      userId: user.id,
    });

    const owed = foundRow(await db.query.followUps.findFirst({ where: { userId: user.id } }));

    await expect(getGoalGenerationAccess({ goalId: goal.id })).resolves.toMatchObject({
      goal: { followUp: { id: owed.id, revision: owed.revision } },
    });
  });

  it("cannot spend, claim a saved graph or finish a newer revision using an older ask", async () => {
    const { goal, user } = await savedGoal();

    await oweFollowUps({
      followUps: [{ input: { goalId: goal.id }, kind: "rebuildGoalCurriculum" }],
      userId: user.id,
    });

    const old = foundRow(await db.query.followUps.findFirst({ where: { userId: user.id } }));
    await recordGoalRebuildSaved({ followUp: old, goalId: goal.id });

    await oweFollowUps({
      followUps: [{ input: { goalId: goal.id }, kind: "rebuildGoalCurriculum" }],
      userId: user.id,
    });

    const input = { followUp: { id: old.id, revision: old.revision }, goalId: goal.id };

    await expect(isGoalRebuildOwed(input)).resolves.toBe(false);

    await recordGoalRebuildSaved(input);

    await finishGoalRebuild({ ...input, failed: true, generationId: "current-run" });

    const newer = foundRow(await db.query.followUps.findFirst({ where: { id: old.id } }));

    expect(newer.revision).toBe(1);
    expect(newer.input).toStrictEqual({ goalId: goal.id });

    await expect(
      db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ buildFailedAt: null });
  });

  it("records terminal failure and ends its row together without failing a newer run", async () => {
    const { goal, user } = await savedGoal();

    await oweFollowUps({
      followUps: [{ input: { goalId: goal.id }, kind: "rebuildGoalCurriculum" }],
      userId: user.id,
    });

    const owed = foundRow(await db.query.followUps.findFirst({ where: { userId: user.id } }));

    await finishGoalRebuild({
      failed: true,
      followUp: owed,
      generationId: "earlier-run",
      goalId: goal.id,
    });

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
      0,
    );

    await expect(
      db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ buildFailedAt: null });
  });
});

async function guestGoal() {
  vi.useFakeTimers({ toFake: ["Date"] });
  // oxlint-disable-next-line react-hooks/rules-of-hooks -- A test helper named like a hook, not a hook.
  await useIsolatedBudgetDay();

  const { goal, user } = await savedGoal();
  await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, user.id));

  // The first build's own claim, as creating the goal makes it.
  await usageRecordsFixture({
    costMicros: getEstimatedCostMicros({ generated: false, kind: "goal" }),
    count: 1,
    createdAt: new Date(),
    kind: "goal",
    userId: user.id,
  });

  return { goal, user };
}

async function oweRebuildFor(goal: { id: string; userId: string }) {
  await oweFollowUps({
    followUps: [{ input: { goalId: goal.id }, kind: "rebuildGoalCurriculum" }],
    userId: goal.userId,
  });

  const row = foundRow(
    await db.query.followUps.findFirst({ where: { key: goal.id, kind: "rebuildGoalCurriculum" } }),
  );

  return { followUp: { id: row.id, revision: row.revision }, goalId: goal.id };
}

describe("a guest's rebuild before and after the plan is revealed", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("builds an answer from onboarding once without the guest's day, and asks for an account for another", async () => {
    const { goal, user } = await guestGoal();
    const costMicros = getEstimatedCostMicros({ generated: true, kind: "goal" });

    await expect(admitGoalRebuild(await oweRebuildFor(goal))).resolves.toMatchObject({
      graphSaved: false,
    });

    await expect(
      db.query.usageRecords
        .findFirst({ where: { kind: "assist", userId: user.id } })
        .then(foundRow),
    ).resolves.toMatchObject({
      costMicros: 0,
      guestSpendMicros: costMicros,
      releasedAt: expect.any(Date),
    });

    await expect(admitGoalRebuild(await oweRebuildFor(goal))).resolves.toBeNull();
    await expect(loadGoalRebuild(goal)).resolves.toBe("signUpRequired");

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, user.id)),
    ).resolves.toBe(2);
  });

  it("asks for an account for a rebuild asked after the plan was revealed", async () => {
    const { goal } = await guestGoal();

    await db
      .update(tables.goals)
      .set({ planRevealedAt: new Date() })
      .where(eq(tables.goals.id, goal.id));

    await expect(admitGoalRebuild(await oweRebuildFor(goal))).resolves.toBeNull();
    await expect(loadGoalRebuild(goal)).resolves.toBe("signUpRequired");

    const retried = await getGoalGenerationAccess({ goalId: goal.id });

    expect(retried).toMatchObject({ goal: { followUp: { revision: 1 } }, status: "ready" });
    await expect(loadGoalRebuild(goal)).resolves.toBe("preparing");
  });

  it("covers the retry of an onboarding rebuild whose run broke before its graph", async () => {
    const { goal } = await guestGoal();
    const first = await oweRebuildFor(goal);

    await expect(admitGoalRebuild(first)).resolves.toMatchObject({ graphSaved: false });

    await finishGoalRebuild({ ...first, failed: true, generationId: "current-run" });

    await expect(loadGoalRebuild(goal)).resolves.toBe("failed");

    const retried = await getGoalGenerationAccess({ goalId: goal.id });

    if (retried.status !== "ready" || !retried.goal.followUp) {
      throw new Error("The retry must owe the rebuild again");
    }

    await expect(
      admitGoalRebuild({ followUp: retried.goal.followUp, goalId: goal.id }),
    ).resolves.toMatchObject({ graphSaved: false });
  });
});
