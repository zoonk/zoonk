import { addDays } from "@zoonk/utils/calendar-day";
/** The rows are date-only, so windows are counted in calendar days ending on `lastDay`. */
export function getRollingDateWindowStarts({ days, lastDay }: { days: number; lastDay: Date }) {
  const currentPeriodStart = addDays(lastDay, 1 - days);
  const previousPeriodStart = addDays(currentPeriodStart, -days);

  return { currentPeriodStart, previousPeriodStart };
}
