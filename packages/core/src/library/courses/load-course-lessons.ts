import "server-only";
import { db } from "@zoonk/db";
import { type ContentStage } from "@zoonk/db/enums";
import { CURRENT_STEPS } from "../lessons/lesson-versions";

export type CourseLesson = { id: string; minutes: number; title: string };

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

  const units = course.courseChapters.map(({ chapter: { id, lessons, title } }) => ({
    id,
    lessons: lessons.flatMap(({ lesson }) =>
      lesson.stage === course.stage
        ? [{ id: lesson.id, minutes: lesson.estimatedMinutes, title: lesson.title }]
        : [],
    ),
    title,
  }));

  return { stage: course.stage, units: units.filter(({ lessons }) => lessons.length > 0) };
}

export async function loadCourseLessons(courseId: string): Promise<CourseLesson[]> {
  const course = await loadCourseUnits(courseId);
  return course?.units.flatMap(({ lessons }) => lessons) ?? [];
}
