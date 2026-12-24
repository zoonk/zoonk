import { found, prisma, queryRows, sql } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { recordGoalGeneration } from "../goals/record-goal-generation";
import { markPlanWrite } from "./_utils/mark-plan-write";
import { claimNoticeLanding, getNoticeWaitEnd } from "./notice-wait";

const NOW = new Date("2026-10-15T12:00:00Z");
const LANDING_MS = 300_000;

async function setup() {
  const user = await userFixture();
  const goal = await goalFixture({ userId: user.id });
  const plan = await planFixture({ goalId: goal.id, noticeWaitUntil: getNoticeWaitEnd(NOW) });
  return { goal, plan, user };
}

async function waitForBlockedBy(holderPid: number) {
  await vi.waitFor(async () => {
    const [waiting] = await queryRows(
      sql`
      SELECT EXISTS (
        SELECT 1 FROM pg_stat_activity
        WHERE datname = current_database() AND ${holderPid} = ANY(pg_blocking_pids(pid))
      ) AS blocked
    `,
      { blocked: "pg/bool@1" },
    );

    expect(waiting?.blocked).toBe(true);
  });
}

describe("notice writes that keep plan inputs, with the planner", () => {
  it.each([1])("completes both writes when the planner holds the plan first (run %i)", async () => {
    const { goal, plan } = await setup();
    const held = Promise.withResolvers<number>();
    const release = Promise.withResolvers<null>();

    const planning = prisma.transaction(async (tx) => {
      await queryRows(sql`SELECT id FROM plans WHERE id = ${plan.id}::uuid FOR UPDATE`, {}, tx);

      const [backend] = await queryRows(
        sql`SELECT pg_backend_pid() AS pid`,
        { pid: "pg/int4@1" },
        tx,
      );

      held.resolve(backend?.pid ?? 0);
      await release.promise;

      await markPlanWrite(tx, plan);

      return found(
        tx.orm.public.Plan.where({ id: plan.id }).updateAll((current, { fns }) => ({
          runId: "concurrent-plan-write",
          version: fns.add(current.version, 1),
        })),
      );
    });

    const holderPid = await held.promise;
    const notice = claimNoticeLanding({ goalId: goal.id, now: NOW });
    const settled = Promise.allSettled([planning, notice]);

    try {
      await waitForBlockedBy(holderPid);
    } finally {
      release.resolve(null);
      await settled;
    }

    const outcomes = await settled;

    expect(outcomes.filter((outcome) => outcome.status === "rejected")).toStrictEqual([]);

    await expect(
      prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow(),
    ).resolves.toMatchObject({
      inputVersion: plan.inputVersion + 1,
      noticeWaitUntil: new Date(NOW.getTime() + LANDING_MS),
      runId: "concurrent-plan-write",
      version: plan.version + 1,
    });

    await claimNoticeLanding({ goalId: goal.id, now: NOW });

    await expect(
      prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow(),
    ).resolves.toMatchObject({ inputVersion: plan.inputVersion + 1 });
  });

  it.each([1])(
    "completes both writes when the notice reaches the learner lock first (run %i)",
    async () => {
      const { goal, plan, user } = await setup();
      const held = Promise.withResolvers<number>();
      const release = Promise.withResolvers<null>();

      const holder = prisma.transaction(async (tx) => {
        await queryRows(sql`SELECT id FROM users WHERE id = ${user.id}::uuid FOR UPDATE`, {}, tx);

        const [backend] = await queryRows(
          sql`SELECT pg_backend_pid() AS pid`,
          { pid: "pg/int4@1" },
          tx,
        );

        held.resolve(backend?.pid ?? 0);
        await release.promise;
      });

      const holderPid = await held.promise;
      const notice = claimNoticeLanding({ goalId: goal.id, now: NOW });

      try {
        await waitForBlockedBy(holderPid);

        const planning = prisma.transaction(async (tx) => {
          await markPlanWrite(tx, plan);

          return found(
            tx.orm.public.Plan.where({ id: plan.id }).updateAll((current, { fns }) => ({
              runId: "concurrent-plan-write",
              version: fns.add(current.version, 1),
            })),
          );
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
        prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow(),
      ).resolves.toMatchObject({
        inputVersion: plan.inputVersion + 1,
        noticeWaitUntil: new Date(NOW.getTime() + LANDING_MS),
        runId: "concurrent-plan-write",
        version: plan.version + 1,
      });
    },
  );

  it("leaves a replacement plan untouched when a notice loses its original plan lock", async () => {
    const { goal, plan } = await setup();
    const held = Promise.withResolvers<number>();
    const replace = Promise.withResolvers<null>();

    const holder = prisma.transaction(async (tx) => {
      await queryRows(sql`SELECT id FROM plans WHERE id = ${plan.id}::uuid FOR UPDATE`, {}, tx);

      const [backend] = await queryRows(
        sql`SELECT pg_backend_pid() AS pid`,
        { pid: "pg/int4@1" },
        tx,
      );

      held.resolve(backend?.pid ?? 0);
      await replace.promise;
      await found(tx.orm.public.Plan.where({ id: plan.id }).deleteAll());
      return tx.orm.public.Plan.create({ goalId: goal.id });
    });

    const holderPid = await held.promise;
    const notice = claimNoticeLanding({ goalId: goal.id, now: NOW });
    const settled = Promise.allSettled([holder, notice]);

    try {
      await waitForBlockedBy(holderPid);
    } finally {
      replace.resolve(null);
      await settled;
    }

    const replacement = await holder;
    await notice;

    await expect(
      prisma.orm.public.Plan.where({ id: replacement.id }).firstOrThrow(),
    ).resolves.toMatchObject({ inputVersion: 0, noticeWaitUntil: null });
  });

  it("records a run without clearing a replacement plan's newer failure", async () => {
    const { goal, plan } = await setup();
    const held = Promise.withResolvers<number>();
    const replace = Promise.withResolvers<null>();

    const holder = prisma.transaction(async (tx) => {
      await queryRows(sql`SELECT id FROM plans WHERE id = ${plan.id}::uuid FOR UPDATE`, {}, tx);

      const [backend] = await queryRows(
        sql`SELECT pg_backend_pid() AS pid`,
        { pid: "pg/int4@1" },
        tx,
      );

      held.resolve(backend?.pid ?? 0);
      await replace.promise;
      await found(tx.orm.public.Plan.where({ id: plan.id }).deleteAll());
      return tx.orm.public.Plan.create({ buildFailedAt: NOW, goalId: goal.id });
    });

    const holderPid = await held.promise;
    const generationId = crypto.randomUUID();
    const writing = recordGoalGeneration({ generationId, goalId: goal.id });
    const settled = Promise.allSettled([holder, writing]);

    try {
      await waitForBlockedBy(holderPid);
    } finally {
      replace.resolve(null);
      await settled;
    }

    const replacement = await holder;
    await writing;

    await expect(
      prisma.orm.public.Plan.where({ id: replacement.id }).firstOrThrow(),
    ).resolves.toMatchObject({ buildFailedAt: NOW, inputVersion: 0 });

    await expect(
      prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow(),
    ).resolves.toMatchObject({ generationRunId: generationId });
  });
});
