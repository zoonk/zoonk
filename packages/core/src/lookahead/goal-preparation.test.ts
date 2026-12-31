import { db, eq, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { studiedLessonsFixture } from "@zoonk/testing/fixtures/goals";
import { courseChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { PATH_NOW, pathGoalFixture, pick, settleItems } from "../stops/_test-utils/path-goal";
import { startedStop } from "../stops/_test-utils/play-stop";
import { listGoalPreparation } from "./goal-preparation";

function unwrite(lessonIds: string[]) {
  return db
    .update(tables.lessons)
    .set({ contentStatus: "pending" })
    .where(matching.lessons({ id: { in: [...lessonIds] } }));
}

describe(listGoalPreparation, () => {
  it("prepares a shared bank only once the learner nears the end of a Library level", async () => {
    freezeClock(PATH_NOW);
    const org = await aiOrganizationFixture();
    const course = await courseFixture({ isPublished: true, organizationId: org.id });

    const { goal, items, chapters } = await pathGoalFixture({
      chapters: [{ lessons: 4, title: "Reading a map" }],
      goal: { kind: "learn", language: "en", primaryCourseId: course.id },
    });

    await courseChapterFixture({ chapterId: pick(chapters, 0).chapter.id, courseId: course.id });
    const prepare = () => listGoalPreparation({ goalId: goal.id, userId: goal.userId });
    const lessons = items.filter((item) => item.kind === "lesson");
    await settleItems({ ids: [pick(lessons, 0).id] });

    expect((await prepare()).testBank).toBeUndefined();

    await settleItems({ ids: [pick(lessons, 1).id] });

    await expect(prepare()).resolves.toMatchObject({
      testBank: {
        batches: expect.arrayContaining([expect.objectContaining({ count: 12 })]),
        scope: `en:${course.id}:beginner`,
      },
    });
  });

  it("writes the stage's lessons, and two past the one being studied as the stage runs out", async () => {
    freezeClock(PATH_NOW);

    const { goal, lessons } = await pathGoalFixture({
      chapters: [
        { lessons: 3, title: "How shares work" },
        { lessons: 3, title: "Picking dividend payers" },
      ],
    });

    const ids = lessons.map((lesson) => lesson.id);
    const written = ids.slice(0, 2);
    const prepared = () => listGoalPreparation({ goalId: goal.id, userId: goal.userId });

    await unwrite(ids);

    await expect(prepared()).resolves.toMatchObject({
      lessonIds: ids.slice(0, 2),
      plannedLessonIds: ids.slice(0, 2),
    });

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(matching.lessons({ id: { in: written } }));

    await startedStop({ goalId: goal.id, stopKey: `lesson:${pick(ids, 0)}` });
    await startedStop({ goalId: goal.id, stopKey: `lesson:${pick(ids, 1)}` });

    await expect(prepared()).resolves.toMatchObject({
      lessonIds: ids.slice(2, 4),
      mockAhead: false,
      plannedLessonIds: ids.slice(0, 4),
      standInSkillIds: [],
    });
  });

  it("asks for the outline of a topic the next stages hold before its lessons exist", async () => {
    freezeClock(PATH_NOW);

    const { goal, items, skills } = await pathGoalFixture({
      chapters: [{ lessons: 5, title: "One" }],
    });

    const topics = items.filter((item) => item.kind === "lesson");

    await db
      .update(tables.planItems)
      .set({ lessonId: null })
      .where(eq(tables.planItems.id, pick(topics, 3).id));

    await expect(
      listGoalPreparation({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({ lessonIds: [], standInSkillIds: [pick(skills, 3).id] });

    await db
      .update(tables.planItems)
      .set({ lessonId: null })
      .where(matching.planItems({ id: { in: topics.slice(0, 3).map((item) => item.id) } }));

    await expect(
      listGoalPreparation({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({
      plannedLessonIds: [],
      standInSkillIds: skills.slice(0, 4).map((skill) => skill.id),
    });
  });

  it("gets a mock's paper written while the stage before it is still open", async () => {
    freezeClock(PATH_NOW);
    const blueprint = await examBlueprintFixture();

    const { goal, user } = await pathGoalFixture({
      goal: { examBlueprintId: blueprint.id, kind: "exam" },
    });

    await subscriptionFixture({ referenceId: user.id });

    await studiedLessonsFixture({ completedAt: PATH_NOW, count: 11, goalId: goal.id });

    await expect(
      listGoalPreparation({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({ forExam: true, mockAhead: false });

    await db
      .delete(tables.planItems)
      .where(matching.planItems({ plan: { goalId: goal.id }, stageId: 0 }));

    await studiedLessonsFixture({ completedAt: PATH_NOW, count: 12, goalId: goal.id });

    await expect(
      listGoalPreparation({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({ mockAhead: true });
  });

  it("prepares a guest's one next lesson, and nothing for a goal that isn't the learner's own", async () => {
    freezeClock(PATH_NOW);
    const { goal, lessons, user } = await pathGoalFixture();
    const other = await pathGoalFixture({ signIn: false });

    await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, user.id));

    await expect(
      listGoalPreparation({ goalId: goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({
      lessonIds: [pick(lessons, 0).id],
      mockAhead: false,
      plannedLessonIds: [pick(lessons, 0).id],
    });

    await expect(
      listGoalPreparation({ goalId: other.goal.id, userId: goal.userId }),
    ).resolves.toMatchObject({ lessonIds: [], plannedLessonIds: [] });
  });
});
