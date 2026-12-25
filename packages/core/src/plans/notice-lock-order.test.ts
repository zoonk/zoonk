import { prisma } from "@zoonk/db";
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

        await tx.plan.update({
          data: { runId: "concurrent-plan-write", version: { increment: 1 } },
          where: { id: plan.id },
        });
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

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toMatchObject({
      inputVersion: plan.inputVersion + 1,
      noticeWaitUntil: new Date(NOW.getTime() + LANDING_MS),
      runId: "concurrent-plan-write",
      version: plan.version + 1,
    });

    await claimNoticeLanding({ goalId: goal.id, now: NOW });

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toMatchObject({
      inputVersion: plan.inputVersion + 1,
    });
  });

  it("completes both writes when the notice reaches the learner lock first", async () => {
    const { goal, plan, user } = await setup();
    const held = Promise.withResolvers<number>();
    const release = Promise.withResolvers<null>();

    const holder = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id}::uuid FOR UPDATE`;
      const [backend] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
      held.resolve(backend?.pid ?? 0);
      await release.promise;
    });

    const holderPid = await held.promise;
    const notice = claimNoticeLanding({ goalId: goal.id, now: NOW });

    try {
      await waitForBlockedStatement(holderPid, LEARNER_LOCK);

      const planning = prisma.$transaction(async (tx) => {
        await markPlanWrite(tx, plan);

        return tx.plan.update({
          data: { runId: "concurrent-plan-write", version: { increment: 1 } },
          where: { id: plan.id },
        });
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

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toMatchObject({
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
        await tx.plan.delete({ where: { id: plan.id } });
        await tx.plan.create({ data: { goalId: goal.id } });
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
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
    ).resolves.toMatchObject({ inputVersion: 0, noticeWaitUntil: null });
  });

  it("records a run without clearing a replacement plan's newer failure", async () => {
    const { goal, plan } = await setup();

    const holder = holdPlanLock({
      beforeCommit: async (tx) => {
        await tx.plan.delete({ where: { id: plan.id } });
        await tx.plan.create({ data: { buildFailedAt: NOW, goalId: goal.id } });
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
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
    ).resolves.toMatchObject({ buildFailedAt: NOW, inputVersion: 0 });

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      generationRunId: generationId,
    });
  });
});
