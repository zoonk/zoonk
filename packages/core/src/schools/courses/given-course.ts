import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type readSchoolCourse, readsWholeCatalog } from "../../courses/school-courses";
import { toCourseSubject } from "../classes/class-shape";
import { listSubjectKeys } from "../classes/subject-keys";
import { type YearRules } from "../places/year-schema";

export type SchoolCourse = Awaited<ReturnType<typeof readSchoolCourse>>;

/**
 * What's given: a subject of the place, with its course once somebody wrote it, or one of Zoonk's own
 * courses, which is a subject of its own.
 */
export const givenCourseSchema = z.strictObject({
  courseId: uuidSchema().nullable(),
  grade: z.string(),
  /** Null for a course of Zoonk's own. */
  subject: z.string().nullable(),
});

export type GivenCourse = z.output<typeof givenCourseSchema>;

/** Whether this course is for this grade: it was written for it, or its readers are old enough for ours. */
export function fitsGrade({
  course,
  given: { courseId, grade, subject },
  rules,
}: {
  course: SchoolCourse;
  given: GivenCourse;
  rules: YearRules;
}): boolean {
  if (subject !== null) {
    const isWritten = course?.gradeKey === grade && course.subjectKey === subject;

    return (
      listSubjectKeys({ gradeKeys: [grade], rules }).includes(subject) && (!courseId || isWritten)
    );
  }

  const age = rules.stages.flatMap(({ grades }) => grades).find(({ key }) => key === grade)?.age;

  return (
    age !== undefined &&
    readsWholeCatalog(age) &&
    course !== null &&
    course.isPublished &&
    course.curriculumId === null
  );
}

export function toGivenSubject({ courseId, subject }: GivenCourse): string {
  return subject ?? toCourseSubject(courseId ?? "");
}
