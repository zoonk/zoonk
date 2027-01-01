import { ContentStage } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { subjectGradesSchema } from "../classes/class-shape";
import { findFollowed } from "../classes/find-followed";
import { type YearRules } from "../places/year-schema";
import { getTeachingLanguage } from "../teaching/teaching-days";
import { pickStage } from "../work/old-enough";

/** What a curriculum's own course is about, which is all it takes to find it. */
const officialCourseSchema = z
  .object({
    /** The publisher's id. */
    curriculum: z.string(),
    gradeKey: z.string(),
    language: z.string(),
    stage: z.enum(ContentStage).nullable(),
    subjectKey: z.string(),
  })
  .meta({ id: "OfficialCourse" });
export type OfficialCourse = z.output<typeof officialCourseSchema>;

/**
 * What a grade learns from in one subject: a course somebody added, or its curriculum's own, whose id only
 * `findCourseId` knows. Both null where it follows nothing.
 */
export const followedCourseSchema = z.object({
  courseId: uuidSchema().nullable(),
  official: officialCourseSchema.nullable(),
});
export type FollowedCourse = z.output<typeof followedCourseSchema>;

type Asked = {
  gradeKey: string;
  /** Where a topic is from, for a class that follows nothing. */
  otherwise?: string;
  rules: YearRules;
  subject: { grades: unknown; subjectKey: string };
};

/** The course a grade's curriculum has in one subject. Null without one, or for a child nobody writes for. */
export function getOfficialCourse({
  gradeKey,
  otherwise,
  rules,
  subject,
}: Asked): OfficialCourse | null {
  const curriculum = findFollowed({ gradeKey, rules, subject }) ?? otherwise;
  const grades = rules.stages.flatMap((stage) => stage.grades);
  const age = grades.find(({ key }) => key === gradeKey)?.age;
  const stage = age === undefined ? undefined : pickStage(age);

  return curriculum && stage !== undefined
    ? {
        curriculum,
        gradeKey,
        language: getTeachingLanguage(rules.languages),
        stage,
        subjectKey: subject.subjectKey,
      }
    : null;
}

/**
 * A class has the course of what it's taught from the start: nobody adds it and no row keeps it, so it's there for
 * every class as soon as somebody wrote its first lesson.
 */
export function findFollowedCourse(asked: Asked): FollowedCourse {
  const { gradeKey, subject } = asked;
  const added = subjectGradesSchema.parse(subject.grades).find(({ grade }) => grade === gradeKey);

  return added?.course
    ? { courseId: added.course, official: null }
    : { courseId: null, official: getOfficialCourse(asked) };
}

/** What a grade learns to speak in a subject, when its course is a language. */
export function findOwnLanguage({
  gradeKey,
  subject,
}: {
  gradeKey: string;
  subject: { grades: unknown };
}): string | null {
  const own = subjectGradesSchema.parse(subject.grades).find(({ grade }) => grade === gradeKey);
  return own?.course && own.language ? own.language.to : null;
}

/** Whether this course, whose place in its curriculum was read before, is the one a grade follows. */
export function isCourseOf({
  course: { id, official },
  followed,
}: {
  course: { id: string; official: OfficialCourse | null };
  followed: FollowedCourse;
}): boolean {
  if (followed.courseId) {
    return followed.courseId === id;
  }

  const { official: asked } = followed;

  return (
    asked !== null &&
    official !== null &&
    asked.curriculum === official.curriculum &&
    asked.gradeKey === official.gradeKey &&
    asked.language === official.language &&
    asked.stage === official.stage &&
    asked.subjectKey === official.subjectKey
  );
}
