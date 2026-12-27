import { isForGrownUps } from "../places/grown-ups";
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

/** What a new class starts with: every subject of its grades. At a university each class has its own, so none. */
export function listFirstSubjects(asked: Parameters<typeof listSubjectKeys>[0]): string[] {
  return isForGrownUps(asked.rules) ? [] : listSubjectKeys(asked);
}

export function hasGrade({ gradeKey, rules }: { gradeKey: string; rules: YearRules }): boolean {
  return rules.stages.some(({ grades }) => grades.some(({ key }) => key === gradeKey));
}
