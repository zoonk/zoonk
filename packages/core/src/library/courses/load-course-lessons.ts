import "server-only";
import { db } from "@zoonk/db";
import { type ContentStage } from "@zoonk/db/enums";
import { type LessonIcon } from "../icons/lesson-icon-contract";
import { loadLessonCovers } from "../lessons/lesson-covers";
import { CURRENT_STEPS } from "../lessons/lesson-versions";
import { type LanguagePath, loadLanguagePath } from "./load-language-path";

export type CourseLesson = {
  id: string;
  minutes: number;
  picture: LessonIcon | null;
  title: string;
};

export type CourseUnit = { id: string; lessons: CourseLesson[]; title: string };

/**
 * A course's chapters with their lessons that can be played, in its order. A lesson written for another
 * age than the course is never one of them, however it got there. A chapter with none left is out.
 */
export async function loadCourseUnits(
  courseId: string,
): Promise<{ stage: ContentStage | null; units: CourseUnit[] } | null> {
  const course = await db.query.courses.findFirst({
    columns: { stage: true },
    where: { id: courseId },
    with: {
      courseChapters: {
        columns: {},
        orderBy: { position: "asc" },
        with: {
          chapter: {
            columns: { id: true, title: true },
            with: {
              lessons: {
                columns: {},
                orderBy: { position: "asc" },
                where: { lesson: { contentStatus: "completed", steps: CURRENT_STEPS } },
                with: {
                  lesson: {
                    columns: { estimatedMinutes: true, id: true, stage: true, title: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!course) {
    return null;
  }

  const covers = await loadLessonCovers({
    lessonIds: course.courseChapters.flatMap(({ chapter: { lessons } }) =>
      lessons.map(({ lesson }) => lesson.id),
    ),
  });

  const units = course.courseChapters.map(({ chapter: { id, lessons, title } }) => ({
    id,
    lessons: lessons.flatMap(({ lesson }) =>
      lesson.stage === course.stage
        ? [
            {
              id: lesson.id,
              minutes: lesson.estimatedMinutes,
              picture: covers.get(lesson.id)?.picture ?? null,
              title: lesson.title,
            },
          ]
        : [],
    ),
    title,
  }));

  return { stage: course.stage, units: units.filter(({ lessons }) => lessons.length > 0) };
}

export async function loadCourseLessons(courseId: string): Promise<CourseLesson[] | LanguagePath> {
  const path = await loadLanguagePath(courseId);

  if (path) {
    return path;
  }

  const course = await loadCourseUnits(courseId);
  return course?.units.flatMap(({ lessons }) => lessons) ?? [];
}
