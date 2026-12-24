import { rulesFor } from "../places/rule-for";
import { type YearRules } from "../places/year-schema";

/** The subjects a grade has in this year, for one or more grades that share a class. */
export function listSubjectKeys({ gradeKeys, rules }: { gradeKeys: string[]; rules: YearRules }) {
  const keys = new Set(
    gradeKeys.flatMap((grade) =>
      rulesFor({ grade, rules: rules.subjects, stages: rules.stages }).map(({ key }) => key),
    ),
  );

  return rules.subjects.map(({ key }) => key).filter((key) => keys.has(key));
}

export function hasGrade({ gradeKey, rules }: { gradeKey: string; rules: YearRules }): boolean {
  return rules.stages.some(({ grades }) => grades.some(({ key }) => key === gradeKey));
}
