import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { subjectGradesSchema } from "../classes/class-shape";
import { findFollowed } from "../classes/find-followed";
import { type YearRules } from "../places/year-schema";

/**
 * Whether a class can be asked something in any of these subjects, or shown a lesson: it follows official topics or
 * a course, or it was given a lesson of its school's own.
 */
export async function hasToAsk({
  classId,
  db,
  gradeKeys,
  rules,
  subjects,
}: {
  classId: string;
  db: SchoolsDb;
  gradeKeys: readonly string[];
  rules: YearRules;
  subjects: readonly { grades: unknown; id: string; subjectKey: string }[];
}): Promise<boolean> {
  const isFollowing = subjects.some(
    (subject) =>
      gradeKeys.some((gradeKey) => findFollowed({ gradeKey, rules, subject }) !== null) ||
      subjectGradesSchema.parse(subject.grades).some(({ course }) => course !== undefined),
  );

  if (isFollowing) {
    return true;
  }

  const given = await db.query.assignments.findFirst({
    columns: { id: true },
    where: {
      classId,
      classSubjectId: { in: subjects.map(({ id }) => id) },
      lessonId: { isNotNull: true },
    },
  });

  return given !== undefined;
}
