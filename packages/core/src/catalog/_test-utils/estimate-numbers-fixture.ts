import { db, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  chapterSkillFixture,
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonsFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";

const NUMBERS_TODAY = "2020-09-28";
export const NUMBERS_NOW = new Date(`${NUMBERS_TODAY}T12:00:00Z`);
const LESSONS_PER_CHAPTER = 4;
const AUTHORED_LESSON_MINUTES = 5;
const QUESTION_SUBJECTS = 4;
const QUESTIONS_PER_SUBJECT = 45;
const UNWRITTEN_LESSONS = 300;

const SUBJECT_NAMES = ["Math", "Science", "Languages", "Humanities", "Essay"];

export async function estimateNumbersFixture() {
  const [course, blueprint, skills] = await Promise.all([
    courseFixture({ format: "exam", isPublished: true, visibility: "public" }),
    examBlueprintFixture({
      structure: {
        formats: [],
        mock: {
          adaptive: false,
          citations: [],
          order: null,
          scoring: { description: "Raw points", method: "raw" },
          sections: [],
          timeLimitMinutes: 60,
          totalQuestions: 180,
        },
        rules: [],
        subjects: SUBJECT_NAMES.map((name, index) => ({
          citation: { passage: "Exam subjects", sourceId: "notice" },
          name,
          questions: index < QUESTION_SUBJECTS ? QUESTIONS_PER_SUBJECT : null,
          topics: [name],
          weight: null,
        })),
      },
    }),
    Promise.all([...SUBJECT_NAMES, "Additional mathematics"].map((name) => skillFixture({ name }))),
  ]);

  const chapters = await Promise.all(
    skills.slice(0, SUBJECT_NAMES.length).map(async (skill, index) => {
      const chapter = await libraryChapterFixture();

      const lessons = await libraryLessonsFixture(LESSONS_PER_CHAPTER, {
        estimatedMinutes: AUTHORED_LESSON_MINUTES,
        homeChapterId: chapter.id,
      });

      await Promise.all([
        courseChapterFixture({
          area: SUBJECT_NAMES[index],
          chapterId: chapter.id,
          courseId: course.id,
          position: index,
        }),
        chapterSkillFixture({ chapterId: chapter.id, skillId: skill.id }),
        ...lessons.flatMap((lesson, position) => [
          chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position }),
          lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
        ]),
      ]);

      return { chapter, lessons };
    }),
  );

  const graph = {
    skills: skills.map((skill, index) => ({
      area: SUBJECT_NAMES[index] ?? "Math",
      courseIds: [course.id],
      lessons: index < SUBJECT_NAMES.length ? 30 : UNWRITTEN_LESSONS,
      name: skill.name,
      round: 0,
      skillId: skill.id,
      topics: [SUBJECT_NAMES[index] ?? "Math"],
      weight: 1,
    })),
  };

  await db
    .insert(tables.examSkillGraphs)
    .values({
      examBlueprintId: blueprint.id,
      generatedAt: NUMBERS_NOW,
      graph,
      language: blueprint.language,
      model: "fixture",
      primaryCourseId: course.id,
      promptVersion: "fixture",
      runId: "fixture",
    });

  return { blueprint, chapters, course, graph, skills };
}
