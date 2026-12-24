import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { requestLessonGenerationFor } from "@zoonk/core/lookahead/request-lesson-generation";
import { and, countRows, found, prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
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
    found(prisma.orm.public.User.where({ id: user.id }).updateAll({ isAnonymous: true })),
    found(prisma.orm.public.Goal.where({ id: goal.id }).updateAll({ openingLessonId: first.id })),
    prisma.orm.public.Lesson.where((row) =>
      row.id.in(written ? [next.id] : [first.id, next.id]),
    ).updateAndCount({ contentStatus: "pending" }),
  ]);

  // Lesson 1 written for this guest used their one new lesson.
  const reserved = written
    ? null
    : await requestLessonGenerationFor({ lessonId: first.id, userId: user.id });

  await found(
    prisma.orm.public.Lesson.where({ id: first.id }).updateAll({ contentStatus: "completed" }),
  );

  // Playing lesson 1 counts its start and checks its plan item off.
  await Promise.all([
    prisma.orm.public.UsageRecord.upsert({
      conflictOn: ["userId", "kind", "targetId"],
      create: { countedAt: new Date(), kind: "lessonStart", targetId: first.id, userId: user.id },
      update: { countedAt: new Date() },
    }),
    prisma.orm.public.PlanItem.where((row) =>
      and(
        row.lessonId.eq(first.id),
        row.plan.some((plan) => plan.goalId.eq(goal.id)),
      ),
    ).updateAndCount({ completedAt: new Date(), status: "done" }),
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
        countRows(prisma.orm.public.UsageRecord.where({ generated: true, userId: input.user.id })),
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
        prisma.orm.public.UsageRecord.where({ generated: true, userId: input.user.id })
          .select("targetId")
          .all(),
      ).resolves.toStrictEqual([{ targetId: input.next.id }]);
    },
  );

  it.each(Object.keys(launches) as (keyof typeof launches)[])(
    "%s writes the next lesson as the account the guest made while their plan was built",
    async (launch) => {
      const input = await guestAfterLessonOne({ written: false });
      const account = await userFixture();

      // What the link leaves the run with: the goal is the account's, the run still says guest.
      await prisma.orm.public.Goal.where({ userId: input.user.id }).updateAndCount({
        userId: account.id,
      });

      await launches[launch](input);

      expect(startedLessons()).toContain(input.next.id);
    },
  );
});
