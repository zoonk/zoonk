import { countRows, found, prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { feedbackFixture } from "@zoonk/testing/fixtures/feedback";
import {
  goalFixture,
  planChangeFixture,
  planFixture,
  planItemFixture,
} from "@zoonk/testing/fixtures/goals";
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
  await found(prisma.orm.public.Course.where({ id: library.course.id }).deleteAll());
  await found(prisma.orm.public.Chapter.where({ id: library.chapter.id }).deleteAll());
  await found(prisma.orm.public.Lesson.where({ id: library.lesson.id }).deleteAll());
  await found(prisma.orm.public.Item.where({ id: library.item.id }).deleteAll());
  await found(prisma.orm.public.ExamBlueprint.where({ id: library.blueprint.id }).deleteAll());
  await found(prisma.orm.public.Source.where({ id: library.source.id }).deleteAll());
}

function countLearnerRows(userId: string) {
  return Promise.all([
    countRows(prisma.orm.public.Goal.where({ userId })),
    countRows(
      prisma.orm.public.Plan.where((row) => row.goal.some((goal) => goal.userId.eq(userId))),
    ),
    countRows(
      prisma.orm.public.PlanItem.where((row) =>
        row.plan.some((plan) => plan.goal.some((goal) => goal.userId.eq(userId))),
      ),
    ),
    countRows(
      prisma.orm.public.PlanChange.where((row) =>
        row.plan.some((plan) => plan.goal.some((goal) => goal.userId.eq(userId))),
      ),
    ),
    countRows(prisma.orm.public.LearnerSkill.where({ userId })),
    countRows(prisma.orm.public.Attempt.where({ userId })),
    countRows(prisma.orm.public.Mistake.where({ userId })),
    countRows(prisma.orm.public.StudySession.where({ userId })),
    countRows(
      prisma.orm.public.StudySessionBlock.where((row) =>
        row.session.some((session) => session.userId.eq(userId)),
      ),
    ),
    countRows(prisma.orm.public.MemoryFact.where({ userId })),
    countRows(prisma.orm.public.Milestone.where({ userId })),
    countRows(prisma.orm.public.LearningEvent.where({ userId })),
    countRows(prisma.orm.public.UserLearningProfile.where({ userId })),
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
      prisma.orm.public.Attempt.where({ userId: user.id }).firstOrThrow(),
      prisma.orm.public.Mistake.where({ userId: user.id }).firstOrThrow(),
      prisma.orm.public.PlanItem.where((row) =>
        row.plan.some((plan) => plan.goalId.eq(goal.id)),
      ).firstOrThrow(),
      prisma.orm.public.StudySessionBlock.where((row) =>
        row.session.some((session) => session.goalId.eq(goal.id)),
      ).firstOrThrow(),
      prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow(),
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
      found(prisma.orm.public.Skill.where({ id: skill.id }).deleteAll()),
    ).rejects.toThrow();
  });

  it("go away with the learner, while feedback messages stay without the user link", async () => {
    const [user, library] = await Promise.all([userFixture(), createLibrary()]);
    await createLearnerRows({ library, userId: user.id });

    const [message, privateChapter] = await Promise.all([
      feedbackFixture({ userId: user.id }),
      libraryChapterFixture({ ownerId: user.id, visibility: "private" }),
    ]);

    await found(prisma.orm.public.User.where({ id: user.id }).deleteAll());

    await expect(countLearnerRows(user.id)).resolves.toStrictEqual(
      Array.from({ length: 13 }, () => 0),
    );

    await expect(
      prisma.orm.public.Feedback.where({ id: message.id }).first(),
    ).resolves.toMatchObject({ userId: null });

    await expect(
      prisma.orm.public.Chapter.where({ id: privateChapter.id }).first(),
    ).resolves.toBeNull();

    await expect(
      prisma.orm.public.Lesson.where({ id: library.lesson.id }).first(),
    ).resolves.not.toBeNull();
  });

  it("go away with the learner together with the private skills they studied", async () => {
    const user = await userFixture();
    const privateSkill = await skillFixture({ ownerId: user.id, visibility: "private" });

    await Promise.all([
      learnerSkillFixture({ skillId: privateSkill.id, userId: user.id }),
      attemptFixture({ skillId: privateSkill.id, userId: user.id }),
    ]);

    await found(prisma.orm.public.User.where({ id: user.id }).deleteAll());

    await expect(
      prisma.orm.public.Skill.where({ id: privateSkill.id }).first(),
    ).resolves.toBeNull();

    await expect(
      countRows(prisma.orm.public.LearnerSkill.where({ userId: user.id })),
    ).resolves.toBe(0);
  });
});
