import { addDays, addMonths, latest } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { type DueIn } from "../../requirements/clocks";

/** By the calendar: 3 months after March 10 is June 10. */
export function addDueIn(day: Date, { count, unit }: DueIn): Date {
  return unit === "days" ? addDays(day, count) : addMonths(day, count);
}

/** What an assignment's columns say. Null: it has one day for all, or none. */
export function readDueIn({
  dueInDays,
  dueInMonths,
}: {
  dueInDays: number | null;
  dueInMonths: number | null;
}): DueIn | null {
  if (dueInDays !== null) {
    return { count: dueInDays, unit: "days" };
  }

  return dueInMonths === null ? null : { count: dueInMonths, unit: "months" };
}

/**
 * By when, for somebody who's there already, of what somebody new has some time from their first day for. That first day
 * can be years ago, so they have at least a week from the day they're told.
 */
export function getDueForThere({ dueIn, toldOn }: { dueIn: DueIn; toldOn: Date }): Date {
  return latest(addDueIn(toldOn, dueIn), addDays(toldOn, DAYS_PER_WEEK));
}
