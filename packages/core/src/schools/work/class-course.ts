import "server-only";
import { type ContentStage } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CourseLesson } from "../../library/courses/load-course-lessons";
import { type SchoolsDb } from "../access/in-schools";

/** `ClassSubject.grades`: the course each grade in the class follows. Whatever else is there is kept. */
const classGradesSchema = z.array(
  z.looseObject({ courseId: uuidSchema().nullable(), gradeKey: z.string() }),
);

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

  const parsed = classGradesSchema.parse(grades);
  return parsed.find((grade) => grade.gradeKey === gradeKey)?.courseId ?? null;
}

/** The first lesson of the course this student hasn't finished in this subject. */
export async function findNextLesson({
  classSubjectId,
  db,
  enrollmentId,
  lessons,
}: {
  classSubjectId: string;
  db: Pick<SchoolsDb, "work">;
  enrollmentId: string;
  lessons: readonly CourseLesson[];
}): Promise<CourseLesson | null> {
  const works = await db.work.findMany({
    select: { assignment: { select: { lessonId: true } } },
    where: {
      assignment: { classSubjectId, kind: "lesson" },
      enrollmentId,
      state: { not: "started" },
    },
  });

  const done = new Set(works.map(({ assignment }) => assignment.lessonId));
  return lessons.find((lesson) => !done.has(lesson.id)) ?? null;
}

/** The youngest reader each stage was written for. Without one, a lesson is today's, for teens and adults. */
const YOUNGEST: Record<ContentStage | "everyoneElse", number> = {
  children: 8,
  everyoneElse: 15,
  youngTeens: 11,
};

/** A child never gets a lesson written for someone older. An older student may be given a simpler one. */
export function isOldEnough({ age, stage }: { age: number; stage: ContentStage | null }): boolean {
  return age >= YOUNGEST[stage ?? "everyoneElse"];
}
