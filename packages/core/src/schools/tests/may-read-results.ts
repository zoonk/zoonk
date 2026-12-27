import { type Assignment, type SQL, sql, type tables } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { type TestRules, readTestRules } from "./test-rules";

type Clock = {
  now: Date;
  /** The school's. For a town's own numbers, each of its schools' has to say so. */
  timeZone: string;
};

/** Whether the last day of a test many classes take is over. */
export function isWindowOver({ lastDay, now, timeZone }: Clock & { lastDay: string }): boolean {
  return getIsoDay({ now, timeZone }) > lastDay;
}

/**
 * Whether this person may see how a test went. One that many classes take on days of their own says nothing until
 * its last day ends, or the right answers would reach a class that hasn't sat it: whoever teaches the class reads
 * their own as any other test's, and nobody else, wherever they look.
 */
export function mayReadResults({
  rules: { window },
  teaches,
  ...clock
}: Clock & {
  rules: Pick<TestRules, "window">;
  /** They teach the class that took it. Never true of a student, a family, or numbers of more than one class. */
  teaches: boolean;
}): boolean {
  return teaches || window === null || isWindowOver({ ...clock, lastDay: window.lastDay });
}

/** The same for any work a class was given. Only a test ever keeps how it went. */
export function mayReadWork({
  assignment: { kind, rules },
  ...asked
}: Clock & { assignment: Pick<Assignment, "kind" | "rules">; teaches: boolean }): boolean {
  return kind !== "test" || mayReadResults({ ...asked, rules: readTestRules(rules) });
}

/** The same for a query that adds up a school's assignments, whoever asks. */
export function isOpenToAll({
  now,
  rules,
  timeZone,
}: Clock & { rules: SQL | typeof tables.assignments.rules }): SQL {
  return sql`COALESCE(${rules}->'window'->>'lastDay' < ${getIsoDay({ now, timeZone })}, TRUE)`;
}
