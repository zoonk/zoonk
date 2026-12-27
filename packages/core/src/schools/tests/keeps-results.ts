import { type Assignment } from "@zoonk/db";
import { readTestRules } from "./test-rules";

type Asked = Pick<Assignment, "dueAt" | "kind" | "rules">;

/**
 * Whether what everyone got is still nobody's to read. A test open over several days is taken by some while the
 * others haven't yet, so its answers and points wait until it closes, also for whoever is done. One that many
 * classes take waits for its last day everywhere, and only whoever teaches the class sees it before. Every page,
 * list and mark asks here.
 */
export function keepsResults(
  { dueAt, kind, rules }: Asked,
  now: Date,
  { teachesIt = false }: { teachesIt?: boolean } = {},
): boolean {
  if (kind !== "test") {
    return false;
  }

  const { isOverDays, round } = readTestRules(rules);
  const isRoundOn = round !== null && new Date(round.endsAt) > now;
  return (isRoundOn && !teachesIt) || (isOverDays && dueAt !== null && dueAt > now);
}
