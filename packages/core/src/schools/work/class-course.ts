import "server-only";
import { type Filter, foundRow } from "@zoonk/db";
import { type CourseLesson } from "../../library/courses/load-course-lessons";
import { type ReadsOf, type SchoolsDb } from "../access/in-schools";
import { subjectGradesSchema } from "../classes/class-shape";
import { listClassLessons } from "./class-place";
import { type ClassToGive } from "./given-to";
import { findOpenLessons } from "./open-lessons";

/** The course each grade of a class follows in one subject. */
export function readSubjectGrades(grades: unknown): Map<string, string | null> {
  return new Map(
    subjectGradesSchema.parse(grades).map(({ course = null, grade }) => [grade, course]),
  );
}

async function readFollowed(db: ReadsOf<"classSubjects">, classSubjectId: string) {
  return foundRow(
    await db.query.classSubjects.findFirst({
      columns: { grades: true },
      where: { id: classSubjectId },
    }),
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
  const { grades } = await readFollowed(db, classSubjectId);
  return readSubjectGrades(grades).get(gradeKey) ?? null;
}

/** The course of each grade that follows one, with how old its students are. */
export async function listClassCourses({
  classSubjectId,
  db,
  given: { ageOf, schoolClass },
}: {
  classSubjectId: string;
  db: ReadsOf<"classSubjects">;
  given: Pick<ClassToGive, "ageOf" | "schoolClass">;
}): Promise<{ age: number; courseId: string; gradeKey: string }[]> {
  const { grades } = await readFollowed(db, classSubjectId);
  const followed = readSubjectGrades(grades);

  return schoolClass.gradeKeys.flatMap((gradeKey) => {
    const courseId = followed.get(gradeKey);
    const age = ageOf(gradeKey);
    return courseId && age !== null ? [{ age, courseId, gradeKey }] : [];
  });
}

/** One year's work of a subject's class, wherever a student was: whoever changes class keeps the lessons they did. */
export function inYearOf(classSubjectId: string) {
  return {
    enrollment: { schoolClass: { year: { classes: { subjects: { id: classSubjectId } } } } },
  } satisfies Filter<"works">;
}

/** The course's lessons this student may open in a subject, and the next of them they haven't done. */
export async function readOpenLessons({
  classSubjectId,
  db,
  lessons,
  personId,
}: {
  classSubjectId: string;
  db: SchoolsDb;
  lessons: readonly CourseLesson[];
  personId: string;
}): Promise<{ next: CourseLesson | null; open: CourseLesson[] }> {
  const works = await db.query.works.findMany({
    columns: {},
    where: {
      ...inYearOf(classSubjectId),
      assignment: { kind: "lesson", lessonId: { in: lessons.map(({ id }) => id) } },
      personId,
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
