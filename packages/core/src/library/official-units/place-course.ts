import "server-only";
import { type ContentStage, prisma } from "@zoonk/db";

/** What one course of a school is about: a grade and a subject of one curriculum. */
export type CoursePlace = { curriculumId: string; gradeKey: string; subjectKey: string };

/** A course is made when its first lesson is planned, and nobody has it until one can be opened. */
export const WITH_READY_LESSON = {
  courseChapters: {
    some: { chapter: { lessons: { some: { lesson: { contentStatus: "completed" } } } } },
  },
} as const;

/** The course of one place, for one age and language. Null until somebody wrote its first lesson. */
export async function findPlacedCourse(
  place: CoursePlace & { language: string; stage: ContentStage | null },
): Promise<string | null> {
  const course = await prisma.course.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true },
    where: { ...place, ...WITH_READY_LESSON, userId: null },
  });

  return course?.id ?? null;
}
