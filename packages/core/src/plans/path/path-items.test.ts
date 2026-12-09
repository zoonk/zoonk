import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { loadPathItems, readPathItems } from "./path-items";

async function datedPlanFixture() {
  const [user, chapter, skill, leftOut, withdrawn] = await Promise.all([
    userFixture(),
    libraryChapterFixture(),
    skillFixture(),
    libraryLessonFixture(),
    libraryLessonFixture({ setAsideAt: new Date() }),
  ]);

  const goal = await goalFixture({ userId: user.id });
  const plan = await planFixture({ goalId: goal.id });
  const scheduledFor = new Date("2020-09-28");

  await Promise.all(
    [
      { lessonId: leftOut.id, status: "skipped" as const },
      { lessonId: withdrawn.id, status: "skipped" as const },
      { kind: "mock" as const, scheduledFor },
      { kind: "checkpoint" as const, scheduledFor },
      { chapterId: chapter.id, facts: { unitCall: { minutes: 5 } }, kind: "checkpoint" as const },
      { lessons: 4, skillId: skill.id, status: "skipped" as const },
      { kind: "boss" as const, phase: 1 },
    ].map((item, position) => planItemFixture({ ...item, planId: plan.id, position })),
  );

  return { chapter, goal, leftOut, skill, withdrawn };
}

describe(loadPathItems, () => {
  it("brings back lessons left out for time, keeps withdrawn ones out and drops dated events", async () => {
    const { chapter, goal, leftOut, skill, withdrawn } = await datedPlanFixture();
    const items = await loadPathItems({ goalId: goal.id });

    expect(items?.map(({ key, status }) => ({ key, status }))).toStrictEqual([
      { key: `lesson:${leftOut.id}`, status: "todo" },
      { key: `lesson:${withdrawn.id}`, status: "skipped" },
      { key: `call:${chapter.id}`, status: "todo" },
      { key: `skill:${skill.id}`, status: "todo" },
      { key: "boss:1", status: "todo" },
    ]);

    await expect(readPathItems(goal.userId, goal.id)).resolves.toStrictEqual(items);
  });
});
