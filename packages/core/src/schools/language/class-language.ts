import { type AdultLanguages, languageCourseId } from "../../library/courses/load-language-path";
import { refuse } from "../access/define-school-capability";
import { subjectGradesSchema, toCourseSubject } from "../classes/class-shape";
import { isGrownUp } from "../places/grown-ups";
import { type Grade } from "../places/place-schema";
import { type YearRules } from "../places/year-schema";
import { getTeachingLanguage } from "../teaching/teaching-days";
import { isOldEnough } from "../work/old-enough";

/** A language's lessons are for readers of 11 and older, so a class with anybody younger has none. */
export function mayLearnLanguage({
  gradeKeys,
  stages,
}: {
  gradeKeys: readonly string[];
  stages: readonly { grades: readonly Pick<Grade, "age" | "key">[] }[];
}): boolean {
  const grades = stages.flatMap((stage) => stage.grades);
  const ageOf = (key: string) => grades.find((grade) => grade.key === key)?.age ?? 0;

  return (
    gradeKeys.length > 0 &&
    gradeKeys.every((key) => isOldEnough({ age: ageOf(key), stage: "youngTeens" }))
  );
}

/** The languages a class has among its subjects. */
export function listClassLanguages(subjects: readonly { grades: unknown }[]): string[] {
  const learned = subjects.flatMap(({ grades }) =>
    subjectGradesSchema.parse(grades).flatMap(({ language }) => language?.to ?? []),
  );

  return [...new Set(learned)];
}

export function classLanguage({
  check,
  gradeKeys,
  loaded,
  reads,
  rules,
  targetLanguage,
}: {
  check: boolean;
  gradeKeys: string[];
  loaded: AdultLanguages;
  /** What they read at home, where the language they learn is the one their school teaches in. */
  reads?: string;
  rules: YearRules;
  targetLanguage: string;
}) {
  const grades = rules.stages.flatMap((stage) => stage.grades);
  const teaches = getTeachingLanguage(rules.languages);
  const from = teaches === targetLanguage ? reads : teaches;

  if (!mayLearnLanguage({ gradeKeys, stages: rules.stages })) {
    return refuse("tooYoung");
  }

  if (!from || from === targetLanguage) {
    return refuse("whichReads");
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
    to: targetLanguage,
  };

  return {
    courseId,
    grades: gradeKeys.map((grade) => ({ course: courseId, grade, language })),
    subjectKey,
  };
}
