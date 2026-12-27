import { type Assignment } from "@zoonk/db";
import { readTestRules } from "./test-rules";

/**
 * Whether what everyone got is still nobody's to read. A test open over several days is taken by some while the
 * others haven't yet, so its answers and points wait until it closes, also for whoever is done. Every page,
 * list and mark asks here.
 */
export function keepsResults(
  { dueAt, kind, rules }: Pick<Assignment, "dueAt" | "kind" | "rules">,
  now: Date,
): boolean {
  return kind === "test" && dueAt !== null && dueAt > now && readTestRules(rules).isOverDays;
}
