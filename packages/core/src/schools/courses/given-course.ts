import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type readSchoolCourse, readsWholeCatalog } from "../../courses/school-courses";
import { type YearRules } from "../places/year-schema";

export type SchoolCourse = Awaited<ReturnType<typeof readSchoolCourse>>;

/** One of Zoonk's own courses, for one grade. What a class is taught has its course without anybody giving it. */
export const givenCourseSchema = z.strictObject({ courseId: uuidSchema(), grade: z.string() });
export type GivenCourse = z.output<typeof givenCourseSchema>;

/** Whether it's a course of ours whose readers this grade is old enough to be. */
export function fitsGrade({
  course,
  grade,
  rules,
}: {
  course: SchoolCourse;
  grade: string;
  rules: YearRules;
}): boolean {
  const age = rules.stages.flatMap(({ grades }) => grades).find(({ key }) => key === grade)?.age;

  return (
    age !== undefined &&
    readsWholeCatalog(age) &&
    course !== null &&
    course.isPublished &&
    course.curriculumId === null
  );
}
