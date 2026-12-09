import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { loadPathItems, readPathItems } from "./path-items";

async function datedPlanFixture() {
  const [user, skill, leftOut, withdrawn] = await Promise.all([
    userFixture(),
    skillFixture(),
    libraryLessonFixture(),
    libraryLessonFixture({ setAsideAt: new Date() }),
  ]);

  const goal = await goalFixture({ userId: user.id });

  const [plan] = await Promise.all([
    planFixture({
      goalId: goal.id,
      graph: {
        phases: [{ milestone: null, name: "Fundamentals" }],
        skills: [{ lessons: 2, name: "Fundamentals", outlined: true, phase: 0, skillId: skill.id }],
      },
      inputsKey: null,
    }),
    prisma.lessonSkill.createMany({
      data: [leftOut, withdrawn].map(({ id }) => ({ lessonId: id, skillId: skill.id })),
    }),
  ]);

  const scheduledFor = new Date("2020-09-28");

  await Promise.all(
    [
      { lessonId: leftOut.id, skillId: skill.id, status: "skipped" as const },
      { lessonId: withdrawn.id, skillId: skill.id, status: "skipped" as const },
      { kind: "mock" as const },
      { kind: "checkpoint" as const },
      { kind: "boss" as const },
    ].map((item, position) =>
      planItemFixture({ ...item, planId: plan.id, position, scheduledFor }),
    ),
  );

  return { goal, leftOut };
}

describe(loadPathItems, () => {
  it("brings back lessons left out for time, excludes withdrawn lessons, and drops dated events", async () => {
    const { goal, leftOut } = await datedPlanFixture();
    const items = await loadPathItems({ goalId: goal.id });

    expect(items?.map(({ key, status }) => ({ key, status }))).toStrictEqual([
      { key: `lesson:${leftOut.id}`, status: "todo" },
      { key: "boss:0", status: "todo" },
    ]);

    await expect(readPathItems(goal.userId, goal.id)).resolves.toStrictEqual(items);
  });
});
