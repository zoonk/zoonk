import "server-only";
import { type ContentStage, type Filter, asc, db, sameAs } from "@zoonk/db";

/** What one course of a school is about: a grade and a subject of one curriculum. */
export type CoursePlace = { curriculumId: string; gradeKey: string; subjectKey: string };

/** A course is made when its first lesson is planned, and nobody has it until one can be opened. */
const WITH_READY_LESSON = {
  courseChapters: { chapter: { lessons: { lesson: { contentStatus: "completed" } } } },
} satisfies Filter<"courses">;

/** The course of one place, for one age and language. Null until somebody wrote its first lesson. */
export async function findPlacedCourse(
  place: CoursePlace & { language: string; stage: ContentStage | null },
): Promise<string | null> {
  const course = await db.query.courses.findFirst({
    columns: { id: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { ...place, ...WITH_READY_LESSON, stage: sameAs(place.stage), userId: { isNull: true } },
  });

  return course?.id ?? null;
}

/** Where a course of everyone's is placed. Null for one that belongs to no curriculum. */
export async function readCoursePlace(
  courseId: string,
): Promise<(CoursePlace & { language: string; stage: ContentStage | null }) | null> {
  const course = await db.query.courses.findFirst({
    columns: { curriculumId: true, gradeKey: true, language: true, stage: true, subjectKey: true },
    where: { id: courseId, userId: { isNull: true } },
  });

  const { curriculumId, gradeKey, subjectKey } = course ?? {};

  return course && curriculumId && gradeKey && subjectKey
    ? { curriculumId, gradeKey, language: course.language, stage: course.stage, subjectKey }
    : null;
}
