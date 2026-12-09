import { prisma } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { startedStop } from "../sets/_test-utils/play-stop";
import { SET_NOW, pick, setGoalFixture } from "../sets/_test-utils/set-goal";
import { listGoalPreparation } from "./goal-preparation";

function setClock() {
  freezeClock();
  vi.setSystemTime(SET_NOW);
}

function unwrite(lessonIds: string[]) {
  return prisma.lesson.updateMany({
    data: { contentStatus: "pending" },
    where: { id: { in: lessonIds } },
  });
}

describe(listGoalPreparation, () => {
  it("writes the open set's lessons now and the first lesson of each of the next two sets later", async () => {
    setClock();

    const { goal, lessons } = await setGoalFixture({
      chapters: [
        { lessons: 6, title: "How shares work" },
        { lessons: 3, title: "Picking dividend payers" },
        { lessons: 3, title: "Living on dividends" },
      ],
    });

    const ids = lessons.map((lesson) => lesson.id);

    await unwrite(ids.slice(1));
    await startedStop({ goalId: goal.id, setId: null, stopKey: `lesson:${pick(ids, 0)}` });

    await expect(
      listGoalPreparation({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({
      dates: null,
      laterLessonIds: [pick(ids, 3), pick(ids, 6)],
      lessonIds: [pick(ids, 1), pick(ids, 2)],
      mockAhead: false,
      plannedLessonIds: [...ids.slice(0, 3), pick(ids, 3), pick(ids, 6)],
      standInSkillIds: [],
    });
  });

  it("asks for the outline of a topic whose lessons the next sets can't be cut from yet", async () => {
    setClock();

    const { goal, items, skills } = await setGoalFixture({
      chapters: [{ lessons: 5, title: "One" }],
    });

    await prisma.planItem.update({ data: { lessonId: null }, where: { id: pick(items, 3).id } });

    await expect(
      listGoalPreparation({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({ lessonIds: [], standInSkillIds: [pick(skills, 3).id] });

    await prisma.planItem.updateMany({
      data: { lessonId: null },
      where: { id: { in: items.slice(0, 3).map((item) => item.id) } },
    });

    await expect(
      listGoalPreparation({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({ plannedLessonIds: [], standInSkillIds: [pick(skills, 0).id] });
  });

  it("gets a mock's paper written while the set before it is still open", async () => {
    setClock();
    const blueprint = await examBlueprintFixture();

    const { goal, user } = await setGoalFixture({
      goal: { examBlueprintId: blueprint.id, kind: "exam" },
    });

    await prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
    });

    const sets = (count: number) =>
      prisma.goalSet.createMany({
        data: Array.from({ length: count }, (_, index) => ({
          finishedAt: index === count - 1 ? null : SET_NOW,
          goalId: goal.id,
          number: index + 1,
          openedAt: new Date(SET_NOW.getTime() - (count - index) * 60_000),
          phase: 0,
        })),
      });

    await sets(4);

    await expect(
      listGoalPreparation({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({ forExam: true, mockAhead: false });

    await prisma.goalSet.deleteMany({ where: { goalId: goal.id } });
    await sets(5);

    await expect(
      listGoalPreparation({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({ mockAhead: true });
  });

  it("prepares a guest's one next lesson, and nothing for a goal that isn't the learner's own", async () => {
    setClock();
    const { goal, lessons, user } = await setGoalFixture();
    const other = await setGoalFixture({ signIn: false });

    await prisma.user.update({ data: { isAnonymous: true }, where: { id: user.id } });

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
