import "server-only";
import { foundRow } from "@zoonk/db";
import { type CourseLesson } from "../../library/courses/load-course-lessons";
import { type ReadsOf, type SchoolsDb } from "../access/in-schools";
import { subjectGradesSchema } from "../classes/class-shape";
import { listClassLessons } from "./class-place";
import { findOpenLessons } from "./open-lessons";

/** The course each grade of a class follows in one subject. */
export function readSubjectGrades(grades: unknown): Map<string, string | null> {
  return new Map(
    subjectGradesSchema.parse(grades).map(({ course = null, grade }) => [grade, course]),
  );
}

/** The course a student's grade follows in one of their subjects. Null before anyone picked one. */
export async function findClassCourse({
  classSubjectId,
  db,
  gradeKey,
}: {
  classSubjectId: string;
  db: ReadsOf<"classSubjects">;
  gradeKey: string;
}): Promise<string | null> {
  const { grades } = foundRow(
    await db.query.classSubjects.findFirst({
      columns: { grades: true },
      where: { id: classSubjectId },
    }),
  );

  return readSubjectGrades(grades).get(gradeKey) ?? null;
}

/** The course's lessons this student may open in a subject, and the next of them they haven't done. */
export async function readOpenLessons({
  classSubjectId,
  db,
  enrollmentId,
  lessons,
}: {
  classSubjectId: string;
  db: SchoolsDb;
  enrollmentId: string;
  lessons: readonly CourseLesson[];
}): Promise<{ next: CourseLesson | null; open: CourseLesson[] }> {
  const works = await db.query.works.findMany({
    columns: {},
    where: {
      assignment: { classSubjectId, kind: "lesson" },
      enrollmentId,
      state: { ne: "started" },
    },
    with: { assignment: { columns: { lessonId: true } } },
  });

  const { mayGoAhead } = foundRow(
    await db.query.classSubjects.findFirst({
      columns: { mayGoAhead: true },
      where: { id: classSubjectId },
    }),
  );

  return findOpenLessons({
    classLessonIds: await listClassLessons({ classSubjectId, db }),
    doneLessonIds: works.flatMap(({ assignment }) => assignment.lessonId ?? []),
    lessons,
    mayGoAhead,
  });
}
