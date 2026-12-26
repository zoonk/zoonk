import { addDays } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";

/**
 * By when, for somebody who's there already, of what somebody new has some days from their first one for. That first day
 * can be years ago, so they have at least a week from the day they're told.
 */
export function getDueForThere({ days, toldOn }: { days: number; toldOn: Date }): Date {
  return addDays(toldOn, Math.max(days, DAYS_PER_WEEK));
}
