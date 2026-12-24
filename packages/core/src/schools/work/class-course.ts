import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CourseLesson } from "../../library/courses/load-course-lessons";
import { type SchoolsDb } from "../access/in-schools";
import { listClassLessons } from "./class-place";
import { findOpenLessons } from "./open-lessons";

/** `ClassSubject.grades`: the course each grade in the class follows. Whatever else is there is kept. */
const classGradesSchema = z.array(
  z.looseObject({ courseId: uuidSchema().nullable(), gradeKey: z.string() }),
);

/** The course each grade of a class follows in one subject. */
export function readSubjectGrades(grades: unknown): Map<string, string | null> {
  return new Map(
    classGradesSchema.parse(grades).map(({ courseId, gradeKey }) => [gradeKey, courseId]),
  );
}

/** The course a student's grade follows in one of their subjects. Null before anyone picked one. */
export async function findClassCourse({
  classSubjectId,
  db,
  gradeKey,
}: {
  classSubjectId: string;
  db: Pick<SchoolsDb, "classSubject">;
  gradeKey: string;
}): Promise<string | null> {
  const { grades } = await db.classSubject.findUniqueOrThrow({
    select: { grades: true },
    where: { id: classSubjectId },
  });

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
  const works = await db.work.findMany({
    select: { assignment: { select: { lessonId: true } } },
    where: {
      assignment: { classSubjectId, kind: "lesson" },
      enrollmentId,
      state: { not: "started" },
    },
  });

  const { mayGoAhead } = await db.classSubject.findUniqueOrThrow({
    select: { mayGoAhead: true },
    where: { id: classSubjectId },
  });

  return findOpenLessons({
    classLessonIds: await listClassLessons({ classSubjectId, db }),
    doneLessonIds: works.flatMap(({ assignment }) => assignment.lessonId ?? []),
    lessons,
    mayGoAhead,
  });
}
