import { findCurriculum } from "../places/curricula-for";
import { type YearRules } from "../places/year-schema";
import { subjectGradesSchema } from "./class-shape";

/** The curriculum one grade of a class's subject follows: what was picked for this class, or the year's. */
export function findFollowed({
  gradeKey,
  rules,
  subject: { grades, subjectKey },
}: {
  gradeKey: string;
  rules: YearRules;
  subject: { grades: unknown; subjectKey: string };
}): string | null {
  const own = subjectGradesSchema.parse(grades).find(({ grade }) => grade === gradeKey);

  return (
    own?.curriculum ??
    findCurriculum({ day: rules.starts, grade: gradeKey, place: rules, subject: subjectKey })
  );
}
