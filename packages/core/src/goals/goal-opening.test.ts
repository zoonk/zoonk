import { type Course, type Skill, and, found, prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import {
  chapterSkillFixture,
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { type GoalOpeningSkill } from "../library/curriculum/opening-graph";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createGoalPath } from "../plans/create-goal-plan";
import { openingCourseFixture } from "./_test-utils/opening-course";
import { resolveReadyOpening } from "./_utils/ready-opening";
import {
  findOpeningStart,
  readSavedGoalOpening,
  saveGoalOpening,
  withLibraryBand,
} from "./goal-opening";

/** A narrow ask's start: the first lesson the course teaches the opening's own skill in. */
async function findOpeningLesson({
  courseId,
  skillId,
  userId,
}: {
  courseId: string;
  skillId: string;
  userId: string;
}): Promise<string | null> {
  const opening: GoalOpeningSkill = {
    course: { countrySpecific: false, id: courseId, key: "course", title: "Course" },
    skill: {
      area: "Area",
      description: "Skill",
      estimatedLessons: 1,
      id: skillId,
      key: "skill",
      level: "beginner",
      name: "Skill",
    },
  };

  const start = await findOpeningStart({ opening, startsSubject: false, userId });
  return start?.lessonId ?? null;
}

function openingFor({ course, skill }: { course: Course; skill: Skill }): GoalOpeningSkill {
  return {
    course: { countrySpecific: false, id: course.id, key: "chosen-course", title: course.title },
    skill: {
      area: "Chosen area",
      description: skill.description,
      estimatedLessons: 3,
      id: skill.id,
      key: "chosen-skill",
      level: "beginner",
      name: skill.name,
    },
  };
}

async function taughtCourse() {
  const [course, skill, chapter, later, first, second] = await Promise.all([
    courseFixture(),
    skillFixture(),
    libraryChapterFixture({ outlineStatus: "completed" }),
    libraryChapterFixture({ outlineStatus: "completed" }),
    libraryLessonFixture(),
    libraryLessonFixture(),
  ]);

  await Promise.all([
    courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position: 0 }),
    courseChapterFixture({ chapterId: later.id, courseId: course.id, position: 1 }),
    chapterSkillFixture({ chapterId: chapter.id, skillId: skill.id }),
    chapterSkillFixture({ chapterId: later.id, skillId: skill.id }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: second.id, position: 1 }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: first.id, position: 0 }),
  ]);

  return { course, first, skill };
}

async function sharedChapterCourse() {
  const [course, chapter, other, opening, otherLesson, openingLesson] = await Promise.all([
    courseFixture(),
    libraryChapterFixture({ outlineStatus: "completed" }),
    skillFixture({ name: "Glycolysis" }),
    skillFixture({ name: "Krebs cycle" }),
    libraryLessonFixture({ title: "Split glucose into pyruvate" }),
    libraryLessonFixture({ title: "Follow acetyl-CoA around the Krebs cycle" }),
  ]);

  await Promise.all([
    courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position: 0 }),
    chapterSkillFixture({ chapterId: chapter.id, skillId: other.id }),
    chapterSkillFixture({ chapterId: chapter.id, skillId: opening.id }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: otherLesson.id, position: 0 }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: openingLesson.id, position: 1 }),
  ]);

  return { course, lessons: { opening: openingLesson, other: otherLesson }, opening, other };
}

describe(findOpeningStart, () => {
  it("opens on the first lesson of the course's first chapter that teaches the skill", async () => {
    const [{ course, first, skill }, user] = await Promise.all([taughtCourse(), userFixture()]);

    await expect(
      findOpeningLesson({ courseId: course.id, skillId: skill.id, userId: user.id }),
    ).resolves.toBe(first.id);
  });

  it("writes a new chapter when the course doesn't teach the skill yet", async () => {
    const [{ course }, other, user] = await Promise.all([
      taughtCourse(),
      skillFixture(),
      userFixture(),
    ]);

    await expect(
      findOpeningLesson({ courseId: course.id, skillId: other.id, userId: user.id }),
    ).resolves.toBeNull();
  });

  it("opens a chapter shared with another skill on the lesson that teaches the skill", async () => {
    const [{ course, lessons, opening, other }, user] = await Promise.all([
      sharedChapterCourse(),
      userFixture(),
    ]);

    await Promise.all([
      lessonSkillFixture({ lessonId: lessons.other.id, skillId: other.id }),
      lessonSkillFixture({ lessonId: lessons.opening.id, skillId: opening.id }),
    ]);

    await expect(
      findOpeningLesson({ courseId: course.id, skillId: opening.id, userId: user.id }),
    ).resolves.toBe(lessons.opening.id);
  });

  it("opens a chapter tagged only with the skill on the lesson linked to it", async () => {
    const [course, chapter, opening, wider, first, linked, user] = await Promise.all([
      courseFixture(),
      libraryChapterFixture({ outlineStatus: "completed" }),
      skillFixture({ name: "Krebs cycle" }),
      skillFixture({ name: "Name glycolysis's products" }),
      libraryLessonFixture({ title: "Split glucose into pyruvate" }),
      libraryLessonFixture({ title: "Follow acetyl-CoA around the Krebs cycle" }),
      userFixture(),
    ]);

    await Promise.all([
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id }),
      chapterSkillFixture({ chapterId: chapter.id, skillId: opening.id }),
      chapterLessonFixture({ chapterId: chapter.id, lessonId: first.id, position: 0 }),
      chapterLessonFixture({ chapterId: chapter.id, lessonId: linked.id, position: 1 }),
      lessonSkillFixture({ lessonId: first.id, skillId: wider.id }),
      lessonSkillFixture({ lessonId: linked.id, skillId: opening.id }),
    ]);

    await expect(
      findOpeningLesson({ courseId: course.id, skillId: opening.id, userId: user.id }),
    ).resolves.toBe(linked.id);
  });

  it("skips a shared chapter that doesn't say which lesson teaches the skill", async () => {
    const [{ course, opening }, onlyOpening, lesson, user] = await Promise.all([
      sharedChapterCourse(),
      libraryChapterFixture({ outlineStatus: "completed" }),
      libraryLessonFixture(),
      userFixture(),
    ]);

    await expect(
      findOpeningLesson({ courseId: course.id, skillId: opening.id, userId: user.id }),
    ).resolves.toBeNull();

    await Promise.all([
      courseChapterFixture({ chapterId: onlyOpening.id, courseId: course.id, position: 1 }),
      chapterSkillFixture({ chapterId: onlyOpening.id, skillId: opening.id }),
      chapterLessonFixture({ chapterId: onlyOpening.id, lessonId: lesson.id, position: 0 }),
    ]);

    await expect(
      findOpeningLesson({ courseId: course.id, skillId: opening.id, userId: user.id }),
    ).resolves.toBe(lesson.id);
  });
});

describe(withLibraryBand, () => {
  it("keeps a Library skill in its own band when the opening names a higher one", async () => {
    const [course, skill] = await Promise.all([
      courseFixture(),
      skillFixture({ level: "beginner" }),
    ]);

    const opening = openingFor({ course, skill });
    const named = { ...opening, skill: { ...opening.skill, level: "advanced" as const } };

    await expect(withLibraryBand({ opening: named })).resolves.toStrictEqual(opening);
  });

  it("starts in the band the learner chose, whatever band the Library skill has", async () => {
    const [course, skill] = await Promise.all([
      courseFixture(),
      skillFixture({ level: "advanced" }),
    ]);

    const opening = openingFor({ course, skill });

    await expect(withLibraryBand({ courseLevel: "beginner", opening })).resolves.toStrictEqual({
      ...opening,
      skill: { ...opening.skill, level: "beginner" },
    });
  });
});

describe(saveGoalOpening, () => {
  it("keeps the first lesson and skill saved when runs save at once", async () => {
    const user = await userFixture();

    const [goal, first, second, firstCourse, secondCourse, firstSkill, secondSkill] =
      await Promise.all([
        goalFixture({ userId: user.id }),
        libraryLessonFixture(),
        libraryLessonFixture(),
        courseFixture(),
        courseFixture(),
        skillFixture(),
        skillFixture(),
      ]);

    const firstOpening = openingFor({ course: firstCourse, skill: firstSkill });
    const secondOpening = openingFor({ course: secondCourse, skill: secondSkill });

    const saved = await Promise.all([
      saveGoalOpening({
        goalId: goal.id,
        lessonId: first.id,
        opening: firstOpening,
        scope: { country: null, ownerId: null },
      }),
      saveGoalOpening({
        goalId: goal.id,
        lessonId: second.id,
        opening: secondOpening,
        scope: { country: null, ownerId: null },
      }),
    ]);

    const [kept] = saved;

    expect([first.id, second.id]).toContain(kept?.lesson.id);
    expect(saved).toStrictEqual([kept, kept]);

    await expect(
      saveGoalOpening({
        goalId: goal.id,
        lessonId: second.id,
        opening: secondOpening,
        scope: { country: null, ownerId: null },
      }),
    ).resolves.toStrictEqual(kept);

    await expect(
      readSavedGoalOpening(goal.id, { country: null, ownerId: null }),
    ).resolves.toStrictEqual({
      lesson: kept?.lesson,
      skill: kept?.lesson.id === first.id ? firstOpening : secondOpening,
    });
  });
});

describe(readSavedGoalOpening, () => {
  it("never hands a learner's private opening to a shared build, even once it started", async () => {
    const user = await userFixture();

    const [goal, lesson, course, skill] = await Promise.all([
      goalFixture({ userId: user.id }),
      libraryLessonFixture(),
      courseFixture({ userId: user.id, visibility: "private" }),
      skillFixture(),
    ]);

    await saveGoalOpening({
      goalId: goal.id,
      lessonId: lesson.id,
      opening: openingFor({ course, skill }),
      scope: { country: null, ownerId: user.id },
    });

    await found(
      prisma.orm.public.Goal.where({ id: goal.id }).updateAll({ openingStartedAt: new Date() }),
    );

    await expect(
      readSavedGoalOpening(goal.id, { country: null, ownerId: user.id }),
    ).resolves.toMatchObject({ lesson: { id: lesson.id } });

    await expect(
      readSavedGoalOpening(goal.id, { country: null, ownerId: null }),
    ).resolves.toBeNull();
  });

  it("keeps a saved opening only for its goal audience", async () => {
    const user = await userFixture();

    const [goal, lesson, course, skill] = await Promise.all([
      goalFixture({ userId: user.id }),
      libraryLessonFixture(),
      courseFixture(),
      skillFixture(),
    ]);

    const request = {
      goalId: goal.id,
      lessonId: lesson.id,
      opening: openingFor({ course, skill }),
      scope: { country: null, ownerId: null },
    };

    await saveGoalOpening(request);

    await found(
      prisma.orm.public.Goal.where({ id: goal.id }).updateAll({ audience: "practitioner" }),
    );

    await expect(
      readSavedGoalOpening(goal.id, { audience: "practitioner", country: null, ownerId: null }),
    ).resolves.toBeNull();

    await expect(saveGoalOpening(request)).resolves.toBeNull();

    await saveGoalOpening({ ...request, scope: { ...request.scope, audience: "practitioner" } });

    await expect(
      readSavedGoalOpening(goal.id, { audience: "practitioner", country: null, ownerId: null }),
    ).resolves.toMatchObject({ lesson: { id: lesson.id } });
  });

  it("hands a practitioner course started from its page its first lesson before the learner opens it", async () => {
    const [user, { chapters, course }] = await Promise.all([
      userFixture(),
      openingCourseFixture({
        audience: "practitioner",
        chapters: [{ level: "overview" }, { level: "beginner" }],
        title: `Practitioner start ${crypto.randomUUID()}`,
      }),
    ]);

    const goal = await goalFixture({
      audience: "practitioner",
      details: { courseStart: { chapterId: null }, level: "none" },
      primaryCourseId: course.id,
      title: course.title,
      userId: user.id,
    });

    const opening = await resolveReadyOpening(prisma, { ...goal, hasMaterial: false });
    await found(prisma.orm.public.Goal.where({ id: goal.id }).updateAll(opening));

    await expect(
      readSavedGoalOpening(goal.id, { audience: "practitioner", country: null, ownerId: null }),
    ).resolves.toMatchObject({ lesson: { id: chapters[0]?.lessons[0]?.id } });
  });

  it("keeps a legacy opening without a country reading in its original country", async () => {
    const user = await userFixture();

    const [{ course, first, skill }, goal] = await Promise.all([
      taughtCourse(),
      goalFixture({ userId: user.id }),
    ]);

    const opening = openingFor({ course, skill });

    await found(
      prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
        openingLessonId: first.id,
        openingSkill: { ...opening, course: { id: course.id, key: "legacy", title: course.title } },
      }),
    );

    await expect(
      readSavedGoalOpening(goal.id, { country: "PT", ownerId: null }),
    ).resolves.toBeNull();

    await expect(
      readSavedGoalOpening(goal.id, { country: null, ownerId: null }),
    ).resolves.toMatchObject({ lesson: { id: first.id } });
  });

  it("never reuses an opening from another country when rebuilding", async () => {
    const user = await userFixture();

    const [{ course, first, skill }, goal] = await Promise.all([
      taughtCourse(),
      goalFixture({ userId: user.id }),
    ]);

    await saveGoalOpening({
      goalId: goal.id,
      lessonId: first.id,
      opening: {
        ...openingFor({ course, skill }),
        course: { ...openingFor({ course, skill }).course, countrySpecific: true },
      },
      scope: { country: null, ownerId: null },
    });

    await expect(
      readSavedGoalOpening(goal.id, { country: "PT", ownerId: null }),
    ).resolves.toBeNull();

    await expect(
      readSavedGoalOpening(goal.id, { country: null, ownerId: null }),
    ).resolves.toMatchObject({ lesson: { id: first.id } });

    await found(prisma.orm.public.Course.where({ id: course.id }).updateAll({ country: "PT" }));

    await expect(
      readSavedGoalOpening(goal.id, { country: "PT", ownerId: null }),
    ).resolves.toMatchObject({ skill: { course: { countrySpecific: true } } });
  });
});

describe("a first lesson the plan doesn't hold", () => {
  it("gives way to the plan's own first lesson, unless the learner already opened it", async () => {
    const user = await userFixture();

    const library = await planLibraryFixture({
      skills: [
        { area: "Biology", lessons: 2 },
        { area: "Biology", lessons: 1 },
      ],
    });

    const setup = async () => {
      const [{ goal }, lesson] = await Promise.all([
        unplannedGoalFixture({ planRevealedAt: null, userId: user.id }),
        libraryLessonFixture({ contentStatus: "completed" }),
      ]);

      await found(
        prisma.orm.public.Goal.where({ id: goal.id }).updateAll({ openingLessonId: lesson.id }),
      );

      return { goalId: goal.id, lessonId: lesson.id };
    };

    const planOpening = async (goalId: string) => {
      await createGoalPath({ goalId, graph: library.graph });

      const [goal, first] = await Promise.all([
        prisma.orm.public.Goal.where({ id: goalId }).firstOrThrow(),
        prisma.orm.public.PlanItem.where((row) =>
          and(
            row.kind.eq("lesson"),
            row.plan.some((entry) => entry.goalId.eq(goalId)),
          ),
        )
          .orderBy((row) => row.position.asc())
          .first(),
      ]);

      return { first: first?.lessonId, opening: goal.openingLessonId };
    };

    const [waiting, opened] = [await setup(), await setup()];

    await found(
      prisma.orm.public.Goal.where({ id: opened.goalId }).updateAll({
        openingStartedAt: new Date(),
      }),
    );

    const replaced = await planOpening(waiting.goalId);

    expect(replaced.opening).not.toBe(waiting.lessonId);
    expect(replaced.opening).toBe(replaced.first);

    await expect(planOpening(opened.goalId)).resolves.toMatchObject({ opening: opened.lessonId });
  });
});
