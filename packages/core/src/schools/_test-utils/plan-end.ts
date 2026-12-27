import { db, matching, tables } from "@zoonk/db";
import { addIsoDays, getIsoDay, parseIsoDay } from "@zoonk/utils/calendar-day";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";

/** When a plan stops whose last day was so many days ago at the school. Hours would miss a day when its clocks change. */
export function endOfPlan(daysAgo: number, timeZone = "America/Chicago"): Date {
  const today = getIsoDay({ now: new Date(), timeZone });

  return getStartOfLocalDay({
    localDate: parseIsoDay(addIsoDays({ day: today, days: 1 - daysAgo })),
    timeZone,
  });
}

/** Moves the end of the contract these schools stand on, or of the town's that has them. */
export function endPlan(referenceIds: readonly string[], daysAgo: number) {
  return db
    .update(tables.subscriptions)
    .set({ periodEnd: endOfPlan(daysAgo), status: "active" })
    .where(matching.subscriptions({ referenceId: { in: [...referenceIds] } }));
}
