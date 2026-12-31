import { db, tables } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { loadPathItems, readPathItems } from "./path-items";

async function earlierPlanFixture() {
  const [user, skill, taught, withdrawn] = await Promise.all([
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
        skills: [{ lessons: 2, name: "Fundamentals", outlined: true, round: 0, skillId: skill.id }],
      },
      inputsKey: null,
    }),
    db
      .insert(tables.lessonSkills)
      .values([taught, withdrawn].map(({ id }) => ({ lessonId: id, skillId: skill.id }))),
  ]);

  await Promise.all(
    [
      { lessonId: taught.id, skillId: skill.id },
      { lessonId: withdrawn.id, skillId: skill.id },
      { kind: "checkpoint" as const },
      { kind: "boss" as const },
    ].map((item, position) =>
      planItemFixture({ ...item, planId: plan.id, position, stageId: null }),
    ),
  );

  return { goal, taught };
}

describe(loadPathItems, () => {
  it("excludes withdrawn lessons, drops a weekly challenge and ends the stage with the saved fight", async () => {
    const { goal, taught } = await earlierPlanFixture();
    const items = await loadPathItems({ goalId: goal.id });

    expect(items?.map(({ key, status }) => ({ key, status }))).toStrictEqual([
      { key: `lesson:${taught.id}`, status: "todo" },
      { key: "boss:1", status: "todo" },
    ]);

    mockSession(goal.userId);

    await expect(readPathItems(goal.userId, goal.id)).resolves.toStrictEqual(items);
  });
});
