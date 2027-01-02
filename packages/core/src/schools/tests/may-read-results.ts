import { type Assignment, type SQL, sql, type tables } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { keepsResults } from "./keeps-results";
import { readTestRules } from "./test-rules";

type Clock = {
  now: Date;
  /** The school's. For a town's own numbers, each of its schools' has to say so. */
  timeZone: string;
};

type Reader = Clock & {
  /** They teach the class that took it. Never true of a student, a family, or numbers of more than one class. */
  teaches: boolean;
};

/** Whether the last day of a test many classes take is over. */
export function isWindowOver({ lastDay, now, timeZone }: Clock & { lastDay: string }): boolean {
  return getIsoDay({ now, timeZone }) > lastDay;
}

/**
 * Whether this person may see how a test went. One that many classes take on days of their own says nothing until
 * its last day ends, or the right answers would reach a class that hasn't sat it: whoever teaches the class reads
 * their own as any other test's, and nobody else, wherever they look. While their own class still has days to take
 * it, not even they do.
 */
export function mayReadResults({
  now,
  teaches,
  test,
  timeZone,
}: Reader & { test: Pick<Assignment, "dueAt" | "kind" | "rules"> }): boolean {
  if (test.kind !== "test") {
    return true;
  }

  const { window } = readTestRules(test.rules);
  const isOut = teaches || !window || isWindowOver({ lastDay: window.lastDay, now, timeZone });
  return isOut && !keepsResults(test, now);
}

type Column<Name extends "dueAt" | "rules"> = SQL | (typeof tables.assignments)[Name];

/** `keepsResults` the other way round, for a query. */
export function whereIsOut({
  dueAt,
  now,
  rules,
}: {
  dueAt: Column<"dueAt">;
  now: Date;
  rules: Column<"rules">;
}): SQL {
  return sql`NOT COALESCE((${rules}->>'isOverDays')::boolean AND ${dueAt} > ${now}::timestamp, FALSE)`;
}

/** The same as `mayReadResults` for a query that adds up assignments. */
export function whereMayReadResults({
  dueAt,
  now,
  rules,
  teaches,
  timeZone,
}: Reader & { dueAt: Column<"dueAt">; rules: Column<"rules"> }): SQL {
  return sql`(
    (${teaches}::boolean OR COALESCE(${rules}->'window'->>'lastDay' < ${getIsoDay({ now, timeZone })}, TRUE))
    AND ${whereIsOut({ dueAt, now, rules })}
  )`;
}
