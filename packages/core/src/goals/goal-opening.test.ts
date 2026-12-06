import { type Course, type Skill, prisma } from "@zoonk/db";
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
import { findOpeningLesson, readSavedGoalOpening, saveGoalOpening } from "./goal-opening";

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

describe(findOpeningLesson, () => {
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

describe(saveGoalOpening, () => {
  it("keeps the first lesson saved when runs save at once", async () => {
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
        country: null,
        goalId: goal.id,
        lessonId: first.id,
        opening: firstOpening,
      }),
      saveGoalOpening({
        country: null,
        goalId: goal.id,
        lessonId: second.id,
        opening: secondOpening,
      }),
    ]);

    const [kept] = saved;

    expect([first.id, second.id]).toContain(kept?.id);
    expect(saved).toStrictEqual([kept, kept]);

    await expect(
      saveGoalOpening({
        country: null,
        goalId: goal.id,
        lessonId: second.id,
        opening: secondOpening,
      }),
    ).resolves.toStrictEqual(kept);

    await expect(readSavedGoalOpening(goal.id, null)).resolves.toStrictEqual({
      lesson: kept,
      skill: kept?.id === first.id ? firstOpening : secondOpening,
    });
  });
});

describe(readSavedGoalOpening, () => {
  it("keeps a saved opening only for its goal audience", async () => {
    const user = await userFixture();

    const [goal, lesson, course, skill] = await Promise.all([
      goalFixture({ userId: user.id }),
      libraryLessonFixture(),
      courseFixture(),
      skillFixture(),
    ]);

    const request = {
      country: null,
      goalId: goal.id,
      lessonId: lesson.id,
      opening: openingFor({ course, skill }),
    };

    await saveGoalOpening(request);
    await prisma.goal.update({ data: { audience: "practitioner" }, where: { id: goal.id } });

    await expect(readSavedGoalOpening(goal.id, null, "practitioner")).resolves.toBeNull();
    await expect(saveGoalOpening(request)).resolves.toBeNull();

    await saveGoalOpening({ ...request, audience: "practitioner" });

    await expect(readSavedGoalOpening(goal.id, null, "practitioner")).resolves.toMatchObject({
      lesson: { id: lesson.id },
    });
  });

  it("retries from the opening skill even when a reused chapter has an older skill tag", async () => {
    const user = await userFixture();

    const [course, chapter, olderSkill, openingSkill, goal] = await Promise.all([
      courseFixture(),
      libraryChapterFixture({ outlineStatus: "completed" }),
      skillFixture({ name: "An older chapter skill" }),
      skillFixture({ name: "The chosen opening skill" }),
      goalFixture({ userId: user.id }),
    ]);

    const lesson = await libraryLessonFixture({ homeChapterId: chapter.id });

    await Promise.all([
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id }),
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: openingSkill.id }),
      prisma.chapterSkill.create({
        data: { chapterId: chapter.id, createdAt: new Date("2026-11-01"), skillId: olderSkill.id },
      }),
      prisma.chapterSkill.create({
        data: {
          chapterId: chapter.id,
          createdAt: new Date("2026-11-02"),
          skillId: openingSkill.id,
        },
      }),
    ]);

    const chosen = await findOpeningLesson({
      courseId: course.id,
      skillId: openingSkill.id,
      userId: user.id,
    });

    expect(chosen).toBe(lesson.id);

    const opening = openingFor({ course, skill: openingSkill });
    await saveGoalOpening({ country: null, goalId: goal.id, lessonId: lesson.id, opening });
    const resumed = await readSavedGoalOpening(goal.id, null);

    expect(resumed?.skill).toStrictEqual(opening);
  });

  it("retries from the selected course when its first lesson is reused from another home chapter", async () => {
    const user = await userFixture();

    const [course, homeCourse, chapter, home, skill, homeSkill, goal] = await Promise.all([
      courseFixture(),
      courseFixture(),
      libraryChapterFixture({ outlineStatus: "completed" }),
      libraryChapterFixture({ outlineStatus: "completed" }),
      skillFixture(),
      skillFixture(),
      goalFixture({ userId: user.id }),
    ]);

    const lesson = await libraryLessonFixture({ homeChapterId: home.id });

    await Promise.all([
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id }),
      courseChapterFixture({ chapterId: home.id, courseId: homeCourse.id }),
      prisma.chapterSkill.create({ data: { chapterId: chapter.id, skillId: skill.id } }),
      prisma.chapterSkill.create({ data: { chapterId: home.id, skillId: homeSkill.id } }),
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
      chapterLessonFixture({ chapterId: home.id, lessonId: lesson.id, position: 0 }),
    ]);

    const chosen = await findOpeningLesson({
      courseId: course.id,
      skillId: skill.id,
      userId: user.id,
    });

    expect(chosen).toBe(lesson.id);

    const opening = openingFor({ course, skill });
    await saveGoalOpening({ country: null, goalId: goal.id, lessonId: lesson.id, opening });
    const resumed = await readSavedGoalOpening(goal.id, null);

    expect(resumed?.skill).toStrictEqual(opening);
  });

  it("keeps a legacy opening without a country reading in its original country", async () => {
    const user = await userFixture();

    const [{ course, first, skill }, goal] = await Promise.all([
      taughtCourse(),
      goalFixture({ userId: user.id }),
    ]);

    const opening = openingFor({ course, skill });

    await prisma.goal.update({
      data: {
        openingLessonId: first.id,
        openingSkill: { ...opening, course: { id: course.id, key: "legacy", title: course.title } },
      },
      where: { id: goal.id },
    });

    await expect(readSavedGoalOpening(goal.id, "PT")).resolves.toBeNull();

    await expect(readSavedGoalOpening(goal.id, null)).resolves.toMatchObject({
      lesson: { id: first.id },
    });
  });

  it("never reuses an opening from another country when rebuilding", async () => {
    const user = await userFixture();

    const [{ course, first, skill }, goal] = await Promise.all([
      taughtCourse(),
      goalFixture({ userId: user.id }),
    ]);

    await saveGoalOpening({
      country: null,
      goalId: goal.id,
      lessonId: first.id,
      opening: {
        ...openingFor({ course, skill }),
        course: { ...openingFor({ course, skill }).course, countrySpecific: true },
      },
    });

    await expect(readSavedGoalOpening(goal.id, "PT")).resolves.toBeNull();

    await expect(readSavedGoalOpening(goal.id, null)).resolves.toMatchObject({
      lesson: { id: first.id },
    });

    await prisma.course.update({ data: { country: "PT" }, where: { id: course.id } });

    await expect(readSavedGoalOpening(goal.id, "PT")).resolves.toMatchObject({
      skill: { course: { countrySpecific: true } },
    });
  });
});
