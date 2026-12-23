import "server-only";
import { prisma } from "@zoonk/db";
import { CURRENT_STEPS } from "../lessons/lesson-versions";

export type CourseLesson = { id: string; title: string };

/**
 * A course's lessons that can be played, in its order. One written for another age than the course is never
 * one of them, however it got there.
 */
export async function loadCourseLessons(courseId: string): Promise<CourseLesson[]> {
  const course = await prisma.course.findUnique({
    select: {
      courseChapters: {
        orderBy: { position: "asc" },
        select: {
          chapter: {
            select: {
              lessons: {
                orderBy: { position: "asc" },
                select: { lesson: { select: { id: true, stage: true, title: true } } },
                where: { lesson: { contentStatus: "completed", steps: { some: CURRENT_STEPS } } },
              },
            },
          },
        },
      },
      stage: true,
    },
    where: { id: courseId },
  });

  const lessons =
    course?.courseChapters.flatMap(({ chapter }) => chapter.lessons.map(({ lesson }) => lesson)) ??
    [];

  return lessons
    .filter((lesson) => lesson.stage === course?.stage)
    .map(({ id, title }) => ({ id, title }));
}
