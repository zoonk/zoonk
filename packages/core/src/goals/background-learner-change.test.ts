import { randomUUID } from "node:crypto";
import { db, eq, foundRow, sql, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, layOutPlanFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { studySessionPlanFixture } from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { safeAsync } from "@zoonk/utils/error";
import { describe, expect, it, vi } from "vitest";
import { setGoalPrimaryCourse } from "../library/curriculum/goal-primary-course";
import { linkGoalToExamBlueprint, unlinkGoalFromSharedExam } from "../library/exams/exam-learners";
import { recordGoalNoticeFormats } from "../library/exams/notice-formats";
import { noticeWaitFixture } from "../plans/_test-utils/notice-landing";
import { claimNoticeLanding, endNoticeWait } from "../plans/notice-wait";
import { recordGoalBuildFailure, recordGoalGeneration } from "./record-goal-generation";

async function setup() {
  const user = await userFixture();
  const goal = await goalFixture({ details: { kept: "answer" }, kind: "exam", userId: user.id });
  const { plan } = await studySessionPlanFixture({ goal, itemsPerSkill: 0, lessons: 1 });
  await layOutPlanFixture(plan.id);
  return { goal, plan, user };
}

async function stamp(userId: string, planId: string) {
  const plan = foundRow(await db.query.plans.findFirst({ where: { id: planId } }));
  return { inputVersion: plan.inputVersion };
}

describe("background goal plan marks", () => {
  it("marks the generation run and cleared failure once, without changing planning inputs", async () => {
    const { goal, plan, user } = await setup();

    await db
      .update(tables.plans)
      .set({ buildFailedAt: new Date() })
      .where(eq(tables.plans.id, plan.id));

    const before = await stamp(user.id, plan.id);
    const input = { generationId: randomUUID(), goalId: goal.id };
    await Promise.all([recordGoalGeneration(input), recordGoalGeneration(input)]);

    await expect(stamp(user.id, plan.id)).resolves.toStrictEqual({ ...before });

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ buildFailedAt: null });

    await recordGoalGeneration({ ...input, goalId: randomUUID() });

    await expect(stamp(user.id, plan.id)).resolves.toStrictEqual({ ...before });
  });

  it.each([false, true])(
    "records build failure only before reveal (revealed: %s)",
    async (revealed) => {
      const { goal, plan, user } = await setup();

      await db
        .update(tables.goals)
        .set({ planRevealedAt: revealed ? new Date() : null })
        .where(eq(tables.goals.id, goal.id));

      await recordGoalGeneration({ generationId: "failing-run", goalId: goal.id });
      const before = await stamp(user.id, plan.id);
      const input = { generationId: "failing-run", goalId: goal.id };
      await Promise.all([recordGoalBuildFailure(input), recordGoalBuildFailure(input)]);

      const saved = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

      expect(Boolean(saved.buildFailedAt)).toBe(!revealed);

      await expect(stamp(user.id, plan.id)).resolves.toStrictEqual({ ...before });

      await recordGoalBuildFailure({ generationId: "failing-run", goalId: randomUUID() });
    },
  );

  it("does not let an earlier run's failure mark the rebuilt plan as failed", async () => {
    const { goal, plan } = await setup();
    await recordGoalGeneration({ generationId: "newer-rebuild", goalId: goal.id });
    await recordGoalBuildFailure({ generationId: "earlier-run", goalId: goal.id });

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ buildFailedAt: null });
  });

  it("serializes competing primary course links and keeps the first choice", async () => {
    const [{ goal, plan, user }, first, second] = await Promise.all([
      setup(),
      courseFixture(),
      courseFixture(),
    ]);

    const before = await stamp(user.id, plan.id);

    await Promise.all([
      setGoalPrimaryCourse({ courseId: first.id, goalId: goal.id }),
      setGoalPrimaryCourse({ courseId: second.id, goalId: goal.id }),
    ]);

    await expect(stamp(user.id, plan.id)).resolves.toStrictEqual({
      inputVersion: before.inputVersion + 1,
    });

    const saved = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));

    expect([first.id, second.id]).toContain(saved.primaryCourseId);
  });

  it("marks blueprint link and unlink, while duplicate requests and private unlinks do nothing", async () => {
    const [{ goal, plan, user }, blueprint] = await Promise.all([setup(), examBlueprintFixture()]);
    const before = await stamp(user.id, plan.id);

    await Promise.all([
      linkGoalToExamBlueprint({ examBlueprintId: blueprint.id, goalId: goal.id }),
      linkGoalToExamBlueprint({ examBlueprintId: blueprint.id, goalId: goal.id }),
    ]);

    await expect(stamp(user.id, plan.id)).resolves.toStrictEqual({
      inputVersion: before.inputVersion + 1,
    });

    await Promise.all([unlinkGoalFromSharedExam(goal.id), unlinkGoalFromSharedExam(goal.id)]);

    await expect(stamp(user.id, plan.id)).resolves.toStrictEqual({
      inputVersion: before.inputVersion + 2,
    });

    const own = await examBlueprintFixture({ ownerId: user.id, visibility: "private" });

    await db
      .update(tables.goals)
      .set({ examBlueprintId: own.id })
      .where(eq(tables.goals.id, goal.id));

    await unlinkGoalFromSharedExam(goal.id);

    await expect(stamp(user.id, plan.id)).resolves.toStrictEqual({
      inputVersion: before.inputVersion + 2,
    });

    await expect(
      linkGoalToExamBlueprint({ examBlueprintId: blueprint.id, goalId: randomUUID() }),
    ).resolves.toBe(false);
  });

  it.each(["link", "unlink"] as const)("%s marks only the researched goal", async (writer) => {
    const [{ goal, plan, user }, blueprint] = await Promise.all([setup(), examBlueprintFixture()]);
    const other = await goalFixture({ userId: user.id });
    const otherPlan = await planFixture({ goalId: other.id });

    await db
      .update(tables.goals)
      .set({ examBlueprintId: blueprint.id })
      .where(eq(tables.goals.id, goal.id));

    if (writer === "link") {
      const next = await examBlueprintFixture();
      await linkGoalToExamBlueprint({ examBlueprintId: next.id, goalId: goal.id });
    } else {
      await unlinkGoalFromSharedExam(goal.id);
    }

    await expect(stamp(user.id, plan.id)).resolves.toStrictEqual({
      inputVersion: plan.inputVersion + 1,
    });

    await expect(stamp(user.id, otherPlan.id)).resolves.toStrictEqual({
      inputVersion: otherPlan.inputVersion,
    });
  });

  it("marks cited notice formats once, preserving answers without changing plan inputs or versions", async () => {
    const { goal, plan, user } = await setup();
    const before = await stamp(user.id, plan.id);

    const request: Parameters<typeof recordGoalNoticeFormats>[0] = {
      documents: [{ sourceId: "notice", text: "The exam has five options per question." }],
      formats: [
        {
          count: null,
          countPassage: null,
          description: "Five choices",
          document: 1,
          entry: null,
          kind: "multipleChoice",
          markingPassage: null,
          options: 5,
          partialCredit: null,
          passage: "five options per question",
          sections: [],
          select: null,
        },
      ],
      goalId: goal.id,
    };

    await Promise.all([recordGoalNoticeFormats(request), recordGoalNoticeFormats(request)]);

    await expect(stamp(user.id, plan.id)).resolves.toStrictEqual({ ...before });

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ version: plan.version });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ details: { kept: "answer", noticeFormats: expect.any(Array) } });

    await recordGoalNoticeFormats(request);

    await expect(stamp(user.id, plan.id)).resolves.toStrictEqual({ ...before });

    await recordGoalNoticeFormats({ ...request, formats: [] });

    await expect(stamp(user.id, plan.id)).resolves.toStrictEqual({ ...before });

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ version: plan.version });
  });

  it("marks notice wait transitions and deadlines, rolling back duplicate and expired claims", async () => {
    const { goal, plan, user } = await setup();
    const now = new Date("2026-10-01T12:00:00Z");
    await noticeWaitFixture({ goalId: goal.id, now });
    const before = await stamp(user.id, plan.id);

    const landing = { goalId: goal.id, now: new Date(now.getTime() + 120_000) };

    await expect(claimNoticeLanding(landing)).resolves.toBe(true);
    await expect(claimNoticeLanding(landing)).resolves.toBe(true);

    await expect(stamp(user.id, plan.id)).resolves.toStrictEqual({ ...before });

    await expect(
      claimNoticeLanding({ goalId: goal.id, now: new Date(now.getTime() + 600_000) }),
    ).resolves.toBe(false);

    await expect(stamp(user.id, plan.id)).resolves.toStrictEqual({ ...before });

    await Promise.all([endNoticeWait(goal.id), endNoticeWait(goal.id)]);

    await expect(stamp(user.id, plan.id)).resolves.toStrictEqual({ ...before });
  });

  it("locks plans before the learner when clearing a run failure, without invalidating plan inputs", async () => {
    const { goal, plan, user } = await setup();
    const ready = Promise.withResolvers<number>();
    const release = Promise.withResolvers<null>();

    const holder = db.transaction(async (tx) => {
      await tx.execute(sql`SET LOCAL lock_timeout = '1s'`);
      await tx.execute(sql`SELECT id FROM goals WHERE id = ${goal.id}::uuid FOR UPDATE`);

      const {
        rows: [backend],
      } = await tx.execute<{ pid: number }>(sql`SELECT pg_backend_pid() AS pid`);

      ready.resolve(backend?.pid ?? 0);
      await release.promise;
    });

    const held = Promise.allSettled([holder]);
    void holder.catch(ready.reject);

    try {
      const holderPid = await ready.promise;

      const writing = Promise.allSettled([
        recordGoalGeneration({ generationId: randomUUID(), goalId: goal.id }),
      ]);

      try {
        await vi.waitFor(async () => {
          const {
            rows: [waiting],
          } = await db.execute<{ blocked: boolean }>(sql`
            SELECT EXISTS (
              SELECT 1 FROM pg_stat_activity
              WHERE datname = current_database() AND ${holderPid} = ANY(pg_blocking_pids(pid))
            ) AS blocked
          `);

          expect(waiting?.blocked).toBe(true);
        });

        const probe = await safeAsync(() =>
          db.transaction((tx) =>
            tx.execute(sql`SELECT id FROM plans WHERE id = ${plan.id}::uuid FOR UPDATE NOWAIT`),
          ),
        );

        expect(probe.error).toMatchObject({ cause: { code: "55P03" } });
      } finally {
        release.resolve(null);
        await writing;
      }

      await expect(writing).resolves.toMatchObject([{ status: "fulfilled" }]);
    } finally {
      release.resolve(null);
      await held;
    }

    await expect(held).resolves.toMatchObject([{ status: "fulfilled" }]);

    await expect(stamp(user.id, plan.id)).resolves.toStrictEqual({
      inputVersion: plan.inputVersion,
    });
  });
});
