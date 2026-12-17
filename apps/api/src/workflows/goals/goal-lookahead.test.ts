import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { requestLessonGenerationFor } from "@zoonk/core/lookahead/request-lesson-generation";
import { prisma } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { pick, setGoalFixture } from "../../../../../packages/core/src/sets/_test-utils/set-goal";
import { getStartMock } from "../_test-utils/start-mock";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { followPlanStart, startLikelyLessons } from "./goal-lookahead";

/**
 * A guest's goal whose path runs A1, B1, B2, A2: lesson 1 (A1) is finished before any set opens, so
 * the set the goal opens next goes on with A2, which isn't written.
 */
async function guestAfterLessonOne({ written }: { written: boolean }) {
  const { goal, items, lessons, user } = await setGoalFixture({
    chapters: [
      { lessons: 2, title: "A" },
      { lessons: 2, title: "B" },
    ],
    signIn: false,
  });

  const [first, next] = [pick(lessons, 0), pick(lessons, 1)];

  for (const [index, position] of [
    [1, 10],
    [2, 1],
    [3, 2],
    [1, 3],
  ] as const) {
    // oxlint-disable-next-line no-await-in-loop -- Each move frees the position the next one takes.
    await prisma.planItem.update({ data: { position }, where: { id: pick(items, index).id } });
  }

  await Promise.all([
    prisma.user.update({ data: { isAnonymous: true }, where: { id: user.id } }),
    prisma.goal.update({ data: { openingLessonId: first.id }, where: { id: goal.id } }),
    prisma.lesson.updateMany({
      data: { contentStatus: "pending" },
      where: { id: { in: written ? [next.id] : [first.id, next.id] } },
    }),
  ]);

  // Lesson 1 written for this guest used their one new lesson.
  const reserved = written
    ? null
    : await requestLessonGenerationFor({ lessonId: first.id, userId: user.id });

  await prisma.lesson.update({ data: { contentStatus: "completed" }, where: { id: first.id } });

  // Playing lesson 1 counts its start and checks its plan item off.
  await Promise.all([
    prisma.usageRecord.upsert({
      create: { countedAt: new Date(), kind: "lessonStart", targetId: first.id, userId: user.id },
      update: { countedAt: new Date() },
      where: { userUsageTarget: { kind: "lessonStart", targetId: first.id, userId: user.id } },
    }),
    prisma.planItem.update({
      data: { completedAt: new Date(), status: "done" },
      where: { id: pick(items, 0).id },
    }),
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
        prisma.usageRecord.count({ where: { generated: true, userId: input.user.id } }),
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
        prisma.usageRecord.findMany({
          select: { targetId: true },
          where: { generated: true, userId: input.user.id },
        }),
      ).resolves.toStrictEqual([{ targetId: input.next.id }]);
    },
  );
});
