import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { feedbackFixture } from "@zoonk/testing/fixtures/feedback";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import {
  attemptFixture,
  learnerSkillFixture,
  mistakeFixture,
} from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import {
  answerExplanationFixture,
  libraryStepFixture,
  mediaAssetFixture,
} from "@zoonk/testing/fixtures/library-steps";
import { memoryFactFixture, milestoneFixture } from "@zoonk/testing/fixtures/memory";
import { planChangeFixture } from "@zoonk/testing/fixtures/plan-changes";
import {
  itemFixture,
  skillFixture,
  skillPrerequisiteFixture,
} from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";

async function createLibrary() {
  const [course, skill, prerequisite, image, source] = await Promise.all([
    courseFixture(),
    skillFixture(),
    skillFixture(),
    mediaAssetFixture(),
    sourceFixture(),
  ]);

  const [chapter, item, blueprint] = await Promise.all([
    libraryChapterFixture({ homeCourseId: course.id }),
    itemFixture({ skillId: skill.id }),
    examBlueprintFixture({ sourceId: source.id }),
    skillPrerequisiteFixture({ prerequisiteId: prerequisite.id, skillId: skill.id }),
  ]);

  const lesson = await libraryLessonFixture({ homeChapterId: chapter.id });

  const [step] = await Promise.all([
    libraryStepFixture({
      itemId: item.id,
      lessonId: lesson.id,
      mediaAssetId: image.id,
      skillId: skill.id,
    }),
    courseChapterFixture({ chapterId: chapter.id, courseId: course.id }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id }),
    lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
  ]);

  await answerExplanationFixture({ stepId: step.id });

  return { blueprint, chapter, course, item, lesson, skill, source, step };
}

type Library = Awaited<ReturnType<typeof createLibrary>>;

async function createLearnerRows({ library, userId }: { library: Library; userId: string }) {
  const goal = await goalFixture({
    examBlueprintId: library.blueprint.id,
    primaryCourseId: library.course.id,
    userId,
  });

  const [plan, session] = await Promise.all([
    planFixture({ goalId: goal.id }),
    studySessionFixture({ goalId: goal.id, userId }),
    learningProfileFixture({ activeGoalId: goal.id, buddyKind: "zu", userId }),
    learnerSkillFixture({ skillId: library.skill.id, userId }),
  ]);

  const [attempt] = await Promise.all([
    attemptFixture({
      itemId: library.item.id,
      skillId: library.skill.id,
      stepId: library.step.id,
      studySessionId: session.id,
      userId,
    }),
    planItemFixture({
      chapterId: library.chapter.id,
      lessonId: library.lesson.id,
      planId: plan.id,
      skillId: library.skill.id,
    }),
    planChangeFixture({ planId: plan.id }),
    studySessionBlockFixture({ lessonId: library.lesson.id, sessionId: session.id }),
    learningEventFixture({ contentIds: { lessonId: library.lesson.id }, userId }),
    memoryFactFixture({ userId }),
    milestoneFixture({ userId }),
  ]);

  await mistakeFixture({
    attemptId: attempt.id,
    itemId: library.item.id,
    skillId: library.skill.id,
    stepId: library.step.id,
    userId,
  });

  return { goal };
}

async function deleteLibraryContent(library: Library) {
  await db.delete(tables.courses).where(eq(tables.courses.id, library.course.id));
  await db.delete(tables.chapters).where(eq(tables.chapters.id, library.chapter.id));
  await db.delete(tables.lessons).where(eq(tables.lessons.id, library.lesson.id));
  await db.delete(tables.items).where(eq(tables.items.id, library.item.id));
  await db.delete(tables.examBlueprints).where(eq(tables.examBlueprints.id, library.blueprint.id));
  await db.delete(tables.sources).where(eq(tables.sources.id, library.source.id));
}

function countLearnerRows(userId: string) {
  return Promise.all([
    db.$count(tables.goals, eq(tables.goals.userId, userId)),
    db.$count(tables.plans, matching.plans({ goal: { userId } })),
    db.$count(tables.planItems, matching.planItems({ plan: { goal: { userId } } })),
    db.$count(tables.planChanges, matching.planChanges({ plan: { goal: { userId } } })),
    db.$count(tables.learnerSkills, eq(tables.learnerSkills.userId, userId)),
    db.$count(tables.attempts, eq(tables.attempts.userId, userId)),
    db.$count(tables.mistakes, eq(tables.mistakes.userId, userId)),
    db.$count(tables.studySessions, eq(tables.studySessions.userId, userId)),
    db.$count(tables.studySessionBlocks, matching.studySessionBlocks({ session: { userId } })),
    db.$count(tables.memoryFacts, eq(tables.memoryFacts.userId, userId)),
    db.$count(tables.milestones, eq(tables.milestones.userId, userId)),
    db.$count(tables.learningEvents, eq(tables.learningEvents.userId, userId)),
    db.$count(tables.userLearningProfiles, eq(tables.userLearningProfiles.userId, userId)),
  ]);
}

describe("learner rows and Library content", () => {
  it("keep every learner row, unlinked, when Library content is deleted", async () => {
    const [user, library] = await Promise.all([userFixture(), createLibrary()]);
    const { goal } = await createLearnerRows({ library, userId: user.id });

    await deleteLibraryContent(library);

    await expect(countLearnerRows(user.id)).resolves.toStrictEqual(
      Array.from({ length: 13 }, () => 1),
    );

    const [attempt, mistake, planItem, block, updatedGoal] = await Promise.all([
      db.query.attempts.findFirst({ where: { userId: user.id } }).then(foundRow),
      db.query.mistakes.findFirst({ where: { userId: user.id } }).then(foundRow),
      db.query.planItems.findFirst({ where: { plan: { goalId: goal.id } } }).then(foundRow),
      db.query.studySessionBlocks
        .findFirst({ where: { session: { goalId: goal.id } } })
        .then(foundRow),
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ]);

    expect(attempt).toMatchObject({ itemId: null, skillId: library.skill.id, stepId: null });
    expect(mistake).toMatchObject({ itemId: null, stepId: null });
    expect(planItem).toMatchObject({ chapterId: null, lessonId: null, skillId: library.skill.id });
    expect(block.lessonId).toBeNull();
    expect(updatedGoal).toMatchObject({ examBlueprintId: null, primaryCourseId: null });
  });

  it("refuse to delete a skill that learners have progress on", async () => {
    const [user, skill] = await Promise.all([userFixture(), skillFixture()]);
    await learnerSkillFixture({ skillId: skill.id, userId: user.id });

    await expect(
      db.delete(tables.skills).where(eq(tables.skills.id, skill.id)).returning().then(foundRow),
    ).rejects.toThrow();
  });

  it("go away with the learner, while feedback messages stay without the user link", async () => {
    const [user, library] = await Promise.all([userFixture(), createLibrary()]);
    await createLearnerRows({ library, userId: user.id });

    const [message, privateChapter] = await Promise.all([
      feedbackFixture({ userId: user.id }),
      libraryChapterFixture({ ownerId: user.id, visibility: "private" }),
    ]);

    await db.delete(tables.users).where(eq(tables.users.id, user.id));

    await expect(countLearnerRows(user.id)).resolves.toStrictEqual(
      Array.from({ length: 13 }, () => 0),
    );

    await expect(db.query.feedback.findFirst({ where: { id: message.id } })).resolves.toMatchObject(
      { userId: null },
    );

    await expect(
      db.query.chapters.findFirst({ where: { id: privateChapter.id } }),
    ).resolves.toBeUndefined();

    await expect(
      db.query.lessons.findFirst({ where: { id: library.lesson.id } }),
    ).resolves.toBeDefined();
  });

  it("go away with the learner together with the private skills they studied", async () => {
    const user = await userFixture();
    const privateSkill = await skillFixture({ ownerId: user.id, visibility: "private" });

    await Promise.all([
      learnerSkillFixture({ skillId: privateSkill.id, userId: user.id }),
      attemptFixture({ skillId: privateSkill.id, userId: user.id }),
    ]);

    await db.delete(tables.users).where(eq(tables.users.id, user.id));

    await expect(
      db.query.skills.findFirst({ where: { id: privateSkill.id } }),
    ).resolves.toBeUndefined();

    await expect(
      db.$count(tables.learnerSkills, eq(tables.learnerSkills.userId, user.id)),
    ).resolves.toBe(0);
  });
});
