import { type Passing } from "./place-schema";
import { ruleFor } from "./rule-for";
import { type YearRules } from "./year-schema";

type Asked<Key extends keyof YearRules> = { grade: string; rules: Pick<YearRules, Key | "stages"> };

/** Whether a grade's reports have a level for each official skill, and nothing for the subject. */
export function isBySkill({ grade, rules: { reportCard, stages } }: Asked<"reportCard">): boolean {
  return ruleFor({ grade, rules: reportCard.bySkill, stages }) !== null;
}

/**
 * What it takes to pass a grade. Nothing adds up where each skill has its level, so no mark holds anybody back
 * there, whatever the grade's own rule says. Who repeats is for the office.
 */
export function findPassing({ grade, rules }: Asked<"passing" | "reportCard">): Passing | null {
  return isBySkill({ grade, rules })
    ? { kind: "always" }
    : ruleFor({ grade, rules: rules.passing, stages: rules.stages });
}
