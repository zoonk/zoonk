import { randomUUID } from "node:crypto";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { requestLessonGenerationFor } from "@zoonk/core/lookahead/request-lesson-generation";
import { db, eq, matching, sql, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { sleep } from "workflow";
import {
  pathGoalFixture,
  pick,
} from "../../../../../packages/core/src/stops/_test-utils/path-goal";
import { getStartMock } from "../_test-utils/start-mock";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { followPlanStart, startLikelyLessons } from "./goal-lookahead";

/**
 * A guest's goal whose path runs A1, A2, B1, B2: lesson 1 (A1) is finished on its own, so the goal
 * goes on with A2, which isn't written.
 */
async function guestAfterLessonOne({ written }: { written: boolean }) {
  const { goal, lessons, user } = await pathGoalFixture({
    chapters: [
      { lessons: 2, title: "A" },
      { lessons: 2, title: "B" },
    ],
    signIn: false,
  });

  const [first, next] = [pick(lessons, 0), pick(lessons, 1)];

  await Promise.all([
    db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, user.id)),
    db.update(tables.goals).set({ openingLessonId: first.id }).where(eq(tables.goals.id, goal.id)),
    db
      .update(tables.lessons)
      .set({ contentStatus: "pending" })
      .where(matching.lessons({ id: { in: written ? [next.id] : [first.id, next.id] } })),
  ]);

  // Lesson 1 written for this guest used their one new lesson.
  const reserved = written
    ? null
    : await requestLessonGenerationFor({ lessonId: first.id, userId: user.id });

  await db
    .update(tables.lessons)
    .set({ contentStatus: "completed" })
    .where(eq(tables.lessons.id, first.id));

  // Playing lesson 1 counts its start and checks its plan item off.
  await Promise.all([
    db
      .insert(tables.usageRecords)
      .values({ countedAt: new Date(), kind: "lessonStart", targetId: first.id, userId: user.id })
      .onConflictDoUpdate({
        set: { countedAt: new Date() },
        target: [
          tables.usageRecords.userId,
          tables.usageRecords.kind,
          tables.usageRecords.targetId,
        ],
      }),
    db
      .update(tables.planItems)
      .set({ completedAt: new Date(), status: "done" })
      .where(matching.planItems({ lessonId: first.id, plan: { goalId: goal.id } })),
  ]);

  const inputs = { goal, isGuest: true } as unknown as GoalCurriculumInputs;
  const context = { analytics: { distinctId: user.id, goalId: goal.id } };

  return { context, first, inputs, next, reserved, user };
}

function startedLessons(): unknown[] {
  return getStartMock()
    .mock.calls.filter(([workflow]) => workflow === lessonContentWorkflow)
    .map(([, args]) => (args as Parameters<typeof lessonContentWorkflow>)[0].lessonId);
}

const launches = {
  followPlanStart: (input: Awaited<ReturnType<typeof guestAfterLessonOne>>) =>
    followPlanStart({ ...input, started: [input.first.id] }),
  startLikelyLessons: async (input: Awaited<ReturnType<typeof guestAfterLessonOne>>) => {
    const { firstLesson } = await startLikelyLessons({ ...input, reportedLessonId: null });
    await firstLesson;
  },
};

describe("a goal's own lesson launches for a guest", () => {
  it.each(Object.keys(launches) as (keyof typeof launches)[])(
    "%s writes no second new lesson once the guest's one is spent",
    async (launch) => {
      const input = await guestAfterLessonOne({ written: false });

      expect(input.reserved).toMatchObject({ status: "start" });

      await launches[launch](input);

      expect(startedLessons()).not.toContain(input.next.id);

      await expect(
        db.$count(
          tables.usageRecords,
          matching.usageRecords({ generated: true, userId: input.user.id }),
        ),
      ).resolves.toBe(1);
    },
  );

  it.each(Object.keys(launches) as (keyof typeof launches)[])(
    "%s spends the guest's one new lesson on the next one when lesson 1 was already written",
    async (launch) => {
      const input = await guestAfterLessonOne({ written: true });

      await launches[launch](input);

      expect(startedLessons()).toContain(input.next.id);

      await expect(
        db.query.usageRecords.findMany({
          columns: { targetId: true },
          where: { generated: true, userId: input.user.id },
        }),
      ).resolves.toStrictEqual([{ targetId: input.next.id }]);
    },
  );

  it.each(Object.keys(launches) as (keyof typeof launches)[])(
    "%s writes the next lesson as the account the guest made while their plan was built",
    async (launch) => {
      const input = await guestAfterLessonOne({ written: false });
      const account = await userFixture();

      // What the link leaves the run with: the goal is the account's, the run still says guest.
      await db
        .update(tables.goals)
        .set({ userId: account.id })
        .where(eq(tables.goals.userId, input.user.id));

      await launches[launch](input);

      expect(startedLessons()).toContain(input.next.id);
    },
  );

  it("writes an account's moving first lesson three times at most, however many are written ahead", async () => {
    const { goal, plan, user } = await pathGoalFixture({
      chapters: [{ lessons: 8, title: "A" }],
      signIn: false,
    });

    const lessonsOfPlan = { planItems: { plan: { goalId: goal.id } } };

    await Promise.all([
      db
        .update(tables.lessons)
        .set({ contentStatus: "pending" })
        .where(matching.lessons(lessonsOfPlan)),
      db
        .insert(tables.usageRecords)
        .values(
          Array.from({ length: 20 }, () => ({
            generated: true,
            kind: "lessonStart" as const,
            targetId: randomUUID(),
            userId: user.id,
          })),
        ),
    ]);

    vi.mocked(sleep).mockImplementation(async () => {
      const first = await db.query.planItems.findFirst({
        orderBy: { position: "asc" },
        where: { kind: "lesson", planId: plan.id, status: "todo" },
      });

      await db
        .update(tables.planItems)
        .set({ status: "skipped" })
        .where(eq(tables.planItems.id, first?.id ?? randomUUID()));

      await db
        .update(tables.plans)
        .set({ version: sql`${tables.plans.version} + 1` })
        .where(eq(tables.plans.id, plan.id));
    });

    const inputs = { goal, isGuest: false } as unknown as GoalCurriculumInputs;
    await followPlanStart({ context: { analytics: {} }, inputs, started: [] });

    expect(startedLessons()).toHaveLength(3);
  });
});
