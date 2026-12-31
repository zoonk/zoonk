import "server-only";
import { type Filter, foundRow } from "@zoonk/db";
import { type CourseLesson } from "../../library/courses/load-course-lessons";
import { type LanguagePath } from "../../library/courses/load-language-path";
import { type ReadsOf, type SchoolsDb } from "../access/in-schools";
import { type FollowedCourse, findFollowedCourse } from "../courses/followed-course";
import { readLanguagePlace } from "../language/student-place";
import { type YearRules } from "../places/year-schema";
import { listClassLessons } from "./class-place";
import { type ClassToGive } from "./given-to";
import { findOpenLessons } from "./open-lessons";

async function readSubject(db: ReadsOf<"classSubjects">, classSubjectId: string) {
  return foundRow(
    await db.query.classSubjects.findFirst({
      columns: { grades: true, mayGoAhead: true, subjectKey: true },
      where: { id: classSubjectId },
    }),
  );
}

/** What a student's grade learns from in one of their subjects. `findCourseId` finds the course. */
export async function findClassCourse({
  classSubjectId,
  db,
  gradeKey,
  rules,
}: {
  classSubjectId: string;
  db: ReadsOf<"classSubjects">;
  gradeKey: string;
  rules: YearRules;
}): Promise<FollowedCourse> {
  const subject = await readSubject(db, classSubjectId);
  return findFollowedCourse({ gradeKey, rules, subject });
}

/** The same for each grade of a class that has one, with how old its students are. */
export async function listClassCourses({
  classSubjectId,
  db,
  given: { ageOf, rules, schoolClass },
}: {
  classSubjectId: string;
  db: ReadsOf<"classSubjects">;
  given: Pick<ClassToGive, "ageOf" | "rules" | "schoolClass">;
}): Promise<(FollowedCourse & { age: number; gradeKey: string })[]> {
  const subject = await readSubject(db, classSubjectId);

  return schoolClass.gradeKeys.flatMap((gradeKey) => {
    const followed = findFollowedCourse({ gradeKey, rules, subject });
    const age = ageOf(gradeKey);
    const hasCourse = followed.courseId !== null || followed.official !== null;
    return hasCourse && age !== null ? [{ ...followed, age, gradeKey }] : [];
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
  followed,
  lessons,
  personId,
}: {
  classSubjectId: string;
  db: SchoolsDb;
  followed: FollowedCourse;
  lessons: CourseLesson[] | LanguagePath;
  personId: string;
}): Promise<{ next: CourseLesson | null; open: CourseLesson[] }> {
  if (!Array.isArray(lessons)) {
    return readLanguagePlace({ db, path: lessons, personId });
  }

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

  const { mayGoAhead } = await readSubject(db, classSubjectId);

  return findOpenLessons({
    classLessonIds: await listClassLessons({ classSubjectId, db }),
    doneLessonIds: works.flatMap(({ assignment }) => assignment.lessonId ?? []),
    lessons,
    mayGoAhead,
    waitsForClass: followed.official !== null,
  });
}
