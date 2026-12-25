import { db, eq, foundRow, sql, tables } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { LEARNER_LOCK, holdPlanLock, waitForBlockedStatement } from "../_test-utils/learner-lock";
import { recordGoalGeneration } from "../goals/record-goal-generation";
import { markPlanWrite } from "./_utils/mark-plan-write";
import { claimNoticeLanding, getNoticeWaitEnd } from "./notice-wait";

const NOW = new Date("2026-10-15T12:00:00Z");
const LANDING_MS = 300_000;
const PLAN_LOCK = /FOR UPDATE OF plan/u;

async function setup() {
  const user = await userFixture();
  const goal = await goalFixture({ userId: user.id });
  const plan = await planFixture({ goalId: goal.id, noticeWaitUntil: getNoticeWaitEnd(NOW) });
  return { goal, plan, user };
}

describe("notice writes that keep plan inputs, with the planner", () => {
  it("completes both writes when the planner holds the plan first", async () => {
    const { goal, plan } = await setup();

    const planning = holdPlanLock({
      beforeCommit: async (tx) => {
        await markPlanWrite(tx, plan);

        await tx
          .update(tables.plans)
          .set({ runId: "concurrent-plan-write", version: sql`${tables.plans.version} + 1` })
          .where(eq(tables.plans.id, plan.id));
      },
      planId: plan.id,
    });

    const holderPid = await planning.pid;
    const notice = claimNoticeLanding({ goalId: goal.id, now: NOW });
    const settled = Promise.allSettled([planning.done, notice]);

    try {
      await waitForBlockedStatement(holderPid, PLAN_LOCK);
    } finally {
      planning.release();
      await settled;
    }

    const outcomes = await settled;

    expect(outcomes.filter((outcome) => outcome.status === "rejected")).toStrictEqual([]);

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({
      inputVersion: plan.inputVersion + 1,
      noticeWaitUntil: new Date(NOW.getTime() + LANDING_MS),
      runId: "concurrent-plan-write",
      version: plan.version + 1,
    });

    await claimNoticeLanding({ goalId: goal.id, now: NOW });

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ inputVersion: plan.inputVersion + 1 });
  });

  it("completes both writes when the notice reaches the learner lock first", async () => {
    const { goal, plan, user } = await setup();
    const held = Promise.withResolvers<number>();
    const release = Promise.withResolvers<null>();

    const holder = db.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM users WHERE id = ${user.id}::uuid FOR UPDATE`);

      const {
        rows: [backend],
      } = await tx.execute<{ pid: number }>(sql`SELECT pg_backend_pid() AS pid`);

      held.resolve(backend?.pid ?? 0);
      await release.promise;
    });

    const holderPid = await held.promise;
    const notice = claimNoticeLanding({ goalId: goal.id, now: NOW });

    try {
      await waitForBlockedStatement(holderPid, LEARNER_LOCK);

      const planning = db.transaction(async (tx) => {
        await markPlanWrite(tx, plan);

        return tx
          .update(tables.plans)
          .set({ runId: "concurrent-plan-write", version: sql`${tables.plans.version} + 1` })
          .where(eq(tables.plans.id, plan.id))
          .returning()
          .then(foundRow);
      });

      const settled = Promise.allSettled([planning, notice]);
      release.resolve(null);
      const outcomes = await settled;

      expect(outcomes.filter((outcome) => outcome.status === "rejected")).toStrictEqual([]);
    } finally {
      release.resolve(null);
      await holder;
      await notice;
    }

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({
      inputVersion: plan.inputVersion + 1,
      noticeWaitUntil: new Date(NOW.getTime() + LANDING_MS),
      runId: "concurrent-plan-write",
      version: plan.version + 1,
    });
  });

  it("leaves a replacement plan untouched when a notice loses its original plan lock", async () => {
    const { goal, plan } = await setup();

    const holder = holdPlanLock({
      beforeCommit: async (tx) => {
        await tx.delete(tables.plans).where(eq(tables.plans.id, plan.id));
        await tx.insert(tables.plans).values({ goalId: goal.id });
      },
      planId: plan.id,
    });

    const holderPid = await holder.pid;
    const notice = claimNoticeLanding({ goalId: goal.id, now: NOW });
    const settled = Promise.allSettled([holder.done, notice]);

    try {
      await waitForBlockedStatement(holderPid, PLAN_LOCK);
    } finally {
      holder.release();
      await settled;
    }

    await holder.done;
    await notice;

    await expect(
      db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ inputVersion: 0, noticeWaitUntil: null });
  });

  it("records a run without clearing a replacement plan's newer failure", async () => {
    const { goal, plan } = await setup();

    const holder = holdPlanLock({
      beforeCommit: async (tx) => {
        await tx.delete(tables.plans).where(eq(tables.plans.id, plan.id));
        await tx.insert(tables.plans).values({ buildFailedAt: NOW, goalId: goal.id });
      },
      planId: plan.id,
    });

    const holderPid = await holder.pid;
    const generationId = crypto.randomUUID();
    const writing = recordGoalGeneration({ generationId, goalId: goal.id });
    const settled = Promise.allSettled([holder.done, writing]);

    try {
      await waitForBlockedStatement(holderPid, PLAN_LOCK);
    } finally {
      holder.release();
      await settled;
    }

    await holder.done;
    await writing;

    await expect(
      db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ buildFailedAt: NOW, inputVersion: 0 });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ generationRunId: generationId });
  });
});
