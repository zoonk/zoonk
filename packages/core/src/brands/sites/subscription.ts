import "server-only";
import { type Filter, type Subscription, type TransactionClient, db } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { io } from "next/cache";
import { COMPANY_PLAN } from "../billing/_utils/company-plan";

/** A failed renewal keeps its access for a week from the start of the unpaid period. */
function liveSubscriptionWhere(now: Date): Filter<"subscriptions"> {
  return {
    OR: [
      { status: { in: ["active", "trialing"] } },
      { periodStart: { gt: new Date(now.getTime() - MS_PER_WEEK), lte: now }, status: "past_due" },
    ],
    endedAt: { isNull: true },
    provider: "stripe",
  };
}

/** Which of these companies pay for their page now. */
export async function findSubscribedBrands(organizationIds: readonly string[]) {
  if (organizationIds.length === 0) {
    return new Set<string>();
  }

  await io();

  const subscriptions = await db.query.subscriptions.findMany({
    columns: { referenceId: true },
    where: { ...liveSubscriptionWhere(new Date()), referenceId: { in: [...organizationIds] } },
  });

  return new Set(subscriptions.map((subscription) => subscription.referenceId));
}

/**
 * The plan by card its owner can change, cancel or keep, one that failed or ends soon too. Of two paid at once the
 * first stays, and we cancel the other.
 */
export async function findCardToChange(organizationId: string): Promise<Subscription | null> {
  const card = await db.query.subscriptions.findFirst({
    orderBy: { id: "asc" },
    where: {
      endedAt: { isNull: true },
      plan: COMPANY_PLAN.name,
      provider: "stripe",
      referenceId: organizationId,
      status: { notIn: ["canceled", "incomplete", "incomplete_expired"] },
    },
  });

  return card ?? null;
}

/** The first of two paid at once, which is the one that stays. */
export async function findBrandSubscription({
  organizationId,
  now,
  db: client = db,
}: {
  organizationId: string;
  now?: Date;
  db?: TransactionClient;
}) {
  if (!now) {
    await io();
  }

  return client.query.subscriptions
    .findFirst({
      columns: {
        cancelAt: true,
        cancelAtPeriodEnd: true,
        id: true,
        periodEnd: true,
        periodStart: true,
        status: true,
      },
      orderBy: { id: "asc" },
      where: { ...liveSubscriptionWhere(now ?? new Date()), referenceId: organizationId },
    })
    .then((row) => row ?? null);
}
