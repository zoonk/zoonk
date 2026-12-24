import { and, found, prisma } from "@zoonk/db";
import { studiedLessonsFixture } from "@zoonk/testing/fixtures/goals";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { PATH_NOW, pathGoalFixture, pick } from "../stops/_test-utils/path-goal";
import { startedStop } from "../stops/_test-utils/play-stop";
import { listGoalPreparation } from "./goal-preparation";

function setClock() {
  freezeClock();
  vi.setSystemTime(PATH_NOW);
}

function unwrite(lessonIds: string[]) {
  return prisma.orm.public.Lesson.where((lesson) => lesson.id.in(lessonIds)).updateAndCount({
    contentStatus: "pending",
  });
}

describe(listGoalPreparation, () => {
  it("writes the open block's lessons now and the first lesson of each of the next two blocks later", async () => {
    setClock();

    const { goal, lessons } = await pathGoalFixture({
      chapters: [
        { lessons: 6, title: "How shares work" },
        { lessons: 3, title: "Picking dividend payers" },
        { lessons: 3, title: "Living on dividends" },
      ],
    });

    const ids = lessons.map((lesson) => lesson.id);

    await unwrite(ids.slice(1));
    await startedStop({ goalId: goal.id, stopKey: `lesson:${pick(ids, 0)}` });

    await expect(
      listGoalPreparation({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({
      laterLessonIds: [pick(ids, 3), pick(ids, 6)],
      lessonIds: [pick(ids, 1), pick(ids, 2)],
      mockAhead: false,
      plannedLessonIds: [...ids.slice(0, 3), pick(ids, 3), pick(ids, 6)],
      standInSkillIds: [],
    });
  });

  it("asks for the outline of a topic the next blocks hold before its lessons exist", async () => {
    setClock();

    const { goal, items, skills } = await pathGoalFixture({
      chapters: [{ lessons: 5, title: "One" }],
    });

    const topics = items.filter((item) => item.kind === "lesson");

    await found(
      prisma.orm.public.PlanItem.where({ id: pick(topics, 3).id }).updateAll({ lessonId: null }),
    );

    await expect(
      listGoalPreparation({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({ lessonIds: [], standInSkillIds: [pick(skills, 3).id] });

    await prisma.orm.public.PlanItem.where((row) =>
      row.id.in(topics.slice(0, 3).map((item) => item.id)),
    ).updateAndCount({ lessonId: null });

    await expect(
      listGoalPreparation({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({
      plannedLessonIds: [],
      standInSkillIds: skills.slice(0, 4).map((skill) => skill.id),
    });
  });

  it("gets a mock's paper written while the block before it is still open", async () => {
    setClock();
    const blueprint = await examBlueprintFixture();

    const { goal, user } = await pathGoalFixture({
      goal: { examBlueprintId: blueprint.id, kind: "exam" },
    });

    await prisma.orm.public.Subscription.create({
      plan: "plus",
      provider: "zoonk",
      referenceId: user.id,
      status: "active",
    });

    await studiedLessonsFixture({ completedAt: PATH_NOW, count: 11, goalId: goal.id });

    await expect(
      listGoalPreparation({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({ forExam: true, mockAhead: false });

    await prisma.orm.public.PlanItem.where((row) =>
      and(
        row.plan.some((plan) => plan.goalId.eq(goal.id)),
        row.stage.eq(0),
      ),
    ).deleteAndCount();

    await studiedLessonsFixture({ completedAt: PATH_NOW, count: 12, goalId: goal.id });

    await expect(
      listGoalPreparation({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({ mockAhead: true });
  });

  it("prepares a guest's one next lesson, and nothing for a goal that isn't the learner's own", async () => {
    setClock();
    const { goal, lessons, user } = await pathGoalFixture();
    const other = await pathGoalFixture({ signIn: false });

    await found(prisma.orm.public.User.where({ id: user.id }).updateAll({ isAnonymous: true }));

    await expect(
      listGoalPreparation({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({
      laterLessonIds: [],
      lessonIds: [pick(lessons, 0).id],
      mockAhead: false,
      plannedLessonIds: [pick(lessons, 0).id],
    });

    await expect(
      listGoalPreparation({ goalId: other.goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({ lessonIds: [], plannedLessonIds: [] });
  });
});
