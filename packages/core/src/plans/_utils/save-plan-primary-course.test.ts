import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { warmUpFixture } from "@zoonk/testing/fixtures/warm-ups";
import { describe, expect, it } from "vitest";
import { savePlanPrimaryCourse } from "./save-plan-primary-course";

const graph = { phases: [], skills: [] };

async function startedGoal() {
  const [user, course, next, deck] = await Promise.all([
    userFixture(),
    courseFixture(),
    courseFixture(),
    warmUpFixture(),
  ]);

  const goal = await goalFixture({
    primaryCourseId: course.id,
    userId: user.id,
    warmUpId: deck.id,
  });

  return { goal, next };
}

function owedDecks(goalId: string) {
  return prisma.followUp.count({ where: { key: goalId, kind: "prepareGoalWarmUp" } });
}

describe(savePlanPrimaryCourse, () => {
  it("owes the goal a new deck when a rebuilt plan moves it to another course", async () => {
    const { goal, next } = await startedGoal();

    await prisma.$transaction((tx) =>
      savePlanPrimaryCourse({ goal, graph, isFirst: false, primaryCourseId: next.id, tx }),
    );

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      primaryCourseId: next.id,
      warmUpId: null,
    });

    await expect(owedDecks(goal.id)).resolves.toBe(1);
  });

  it("keeps the deck and owes none when a first plan picks its course", async () => {
    const { goal, next } = await startedGoal();

    await prisma.$transaction((tx) =>
      savePlanPrimaryCourse({ goal, graph, isFirst: true, primaryCourseId: next.id, tx }),
    );

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      primaryCourseId: next.id,
      warmUpId: goal.warmUpId,
    });

    await expect(owedDecks(goal.id)).resolves.toBe(0);
  });
});
