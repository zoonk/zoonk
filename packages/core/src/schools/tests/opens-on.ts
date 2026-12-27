import { type Assignment } from "@zoonk/db";
import { toSchoolDay } from "../work/given-rows";
import { readTestRules } from "./test-rules";

/**
 * The day a test opens, when it stays open until a later one. Null for anything else, whose one day says it all.
 */
export function findOpensOn(
  { kind, opensAt, rules }: Pick<Assignment, "kind" | "opensAt" | "rules">,
  timeZone: string,
): string | null {
  return kind === "test" && opensAt && readTestRules(rules).isOverDays
    ? toSchoolDay(opensAt, timeZone)
    : null;
}
