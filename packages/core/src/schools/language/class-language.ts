import { type AdultLanguages, languageCourseId } from "../../library/courses/load-language-path";
import { refuse } from "../access/define-school-capability";
import { toCourseSubject } from "../classes/class-shape";
import { isGrownUp } from "../places/grown-ups";
import { type YearRules } from "../places/year-schema";
import { getTeachingLanguage } from "../teaching/teaching-days";
import { isOldEnough } from "../work/old-enough";

export function classLanguage({
  gradeKeys,
  rules,
  loaded,
  targetLanguage,
  check,
  suggest,
}: {
  gradeKeys: string[];
  rules: YearRules;
  loaded: AdultLanguages;
  targetLanguage: string;
  check: boolean;
  suggest?: number;
}) {
  const grades = rules.stages.flatMap((stage) => stage.grades);
  const from = getTeachingLanguage(rules.languages);

  if (
    from === targetLanguage ||
    gradeKeys.length === 0 ||
    gradeKeys.some(
      (key) =>
        !isOldEnough({
          age: grades.find((grade) => grade.key === key)?.age ?? 0,
          stage: "youngTeens",
        }),
    )
  ) {
    return refuse("notFound");
  }

  const adult = gradeKeys.every((key) =>
    isGrownUp({ age: grades.find((grade) => grade.key === key)?.age ?? 0 }),
  );

  const courseId = languageCourseId(from, targetLanguage, adult ? loaded : null);
  const subjectKey = toCourseSubject(courseId);

  const language = {
    check,
    from,
    stage: adult ? null : ("youngTeens" as const),
    suggest,
    to: targetLanguage,
  };

  return {
    courseId,
    grades: gradeKeys.map((grade) => ({ course: courseId, grade, language })),
    subjectKey,
  };
}
