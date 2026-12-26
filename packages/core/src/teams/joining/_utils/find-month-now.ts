import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { latest } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { findLivePlan, getPlanMonth } from "../../../companies/money/find-live-plan";
import { findCard } from "../../../contracts/card";
import { listHeldPlans } from "../../../contracts/held-plans";
import { findFirstStart } from "../../../contracts/plan-changes";
import { readPlans } from "../../../contracts/read-plans";
import { systemDb } from "../../access/system-db";
import { readToday } from "../../people/_utils/read-today";

type Company = { now: Date; organizationId: string };

export type Month = { firstDay: Date; startsAt: Date; subscriptionId: string };

/** Its plan's, also while a payment that failed or our team keeps a card paused: its month goes on, and is asked for. */
async function findPlanMonth(tx: TransactionClient, { now, organizationId }: Company) {
  const live = await findLivePlan(tx, { now, organizationId, product: "teams" });

  if (live) {
    return { ...getPlanMonth(live, now), subscriptionId: live.id };
  }

  const { cards } = await readPlans({
    db: tx,
    now,
    organizationIds: [organizationId],
    product: "teams",
  });

  const card = findCard(cards);

  // Ours, since Stripe cuts a month short at the moment our team pauses it.
  const month = card?.periodStart
    ? await tx.query.brandPeriods.findFirst({
        columns: { endsAt: true, startsAt: true, subscriptionId: true },
        where: { startsAt: { eq: card.periodStart }, subscriptionId: card.id },
      })
    : null;

  return month ?? null;
}

/**
 * The month of its plan that today is in. A card's goes on in Stripe until the hour it was bought at, or until we hear
 * that another one began, and by then all of its days are over.
 */
export async function findMonthNow(
  tx: TransactionClient,
  { now, organizationId }: Company,
): Promise<Month | null> {
  const [month, { timeZone, today }, { cards }] = await Promise.all([
    findPlanMonth(tx, { now, organizationId }),
    readToday(systemDb(tx, organizationId), now),
    readPlans({ db: tx, now, organizationIds: [organizationId], product: "teams" }),
  ]);

  if (!month) {
    return null;
  }

  const { endsAt, startsAt, subscriptionId } = month;
  const toDay = (date: Date) => getDateInTimeZone({ date, timeZone });
  const began = toDay(endsAt) <= today ? endsAt : startsAt;
  // One bought on another plan's last day has none of its own before the next.
  const startsOn = cards.find(({ id }) => id === subscriptionId)?.startsOn;
  const firstDay = startsOn ? latest(toDay(began), startsOn) : toDay(began);
  return { firstDay, startsAt: began, subscriptionId };
}

/** Without a plan, the first day that another one could have: today, unless one that's over had it. */
export async function findFreeDay(
  tx: TransactionClient,
  { now, organizationId }: Company,
): Promise<Date> {
  const [plans, { today }] = await Promise.all([
    readPlans({ db: tx, now, organizationIds: [organizationId], product: "teams" }),
    readToday(systemDb(tx, organizationId), now),
  ]);

  return findFirstStart(listHeldPlans(plans), today);
}
