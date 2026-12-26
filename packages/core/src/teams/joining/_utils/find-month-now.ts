import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { findLivePlan, getPlanMonth } from "../../../companies/money/find-live-plan";
import { systemDb } from "../../access/system-db";
import { readToday } from "../../people/_utils/read-today";

export type Month = { firstDay: Date; startsAt: Date; subscriptionId: string };

/**
 * The month of its plan that today is in. A card's goes on in Stripe until the hour it was bought at, or until we hear
 * that another one began, and by then all of its days are over.
 */
export async function findMonthNow(
  tx: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<Month | null> {
  const [plan, { timeZone, today }] = await Promise.all([
    findLivePlan(tx, { now, organizationId, product: "teams" }),
    readToday(systemDb(tx, organizationId), now),
  ]);

  if (!plan) {
    return null;
  }

  const { endsAt, startsAt } = getPlanMonth(plan, now);
  const toDay = (date: Date) => getDateInTimeZone({ date, timeZone });
  const began = toDay(endsAt) <= today ? endsAt : startsAt;
  return { firstDay: toDay(began), startsAt: began, subscriptionId: plan.id };
}
