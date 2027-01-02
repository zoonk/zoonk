import { db, matching, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { type SchoolPlanName } from "../plans/school-plan";

const PAID = { currency: "USD", price: 120_000n } as const;

/** The day it is so many days ago at the school. Hours would miss one when its clocks change. */
export function dayAgo(days: number, timeZone = "America/Chicago"): Date {
  return addDays(getDateInTimeZone({ date: new Date(), timeZone }), -days);
}

/** When a plan stops whose last day was so many days ago at the school. */
export function endOfPlan(daysAgo: number, timeZone = "America/Chicago"): Date {
  return getStartOfLocalDay({ localDate: dayAgo(daysAgo - 1, timeZone), timeZone });
}

/** Moves the last day of the contract these schools stand on, or of the town's that has them, which is paid. */
export function endPlan(organizationIds: readonly string[], daysAgo: number) {
  return db
    .update(tables.organizationContracts)
    .set({ ...PAID, endsOn: dayAgo(daysAgo) })
    .where(matching.organizationContracts({ organizationId: { in: [...organizationIds] } }));
}

/** It pays for what it has, which is this plan. */
export async function payFor(organizationId: string, plan: SchoolPlanName): Promise<void> {
  await db
    .update(tables.subscriptions)
    .set({ plan })
    .where(matching.subscriptions({ referenceId: organizationId }));

  await db
    .update(tables.organizationContracts)
    .set(PAID)
    .where(matching.organizationContracts({ organizationId }));
}
