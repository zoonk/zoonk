import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { COMPANY_KIND } from "@zoonk/auth/stripe/company-events";
import { isUnpaid, toDate } from "@zoonk/auth/stripe/stop-web-plus";
import { type TransactionClient, db, eq, foundRow, tables } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { sitePageTags } from "../sites/get-site";
import { COMPANY_PLAN } from "./_utils/company-plan";
import { fetchAiPriceMicros } from "./_utils/company-price";
import { lockBill, lockPlan } from "./_utils/lock-bill";
import { openPeriod } from "./_utils/period";
import type Stripe from "stripe";

/**
 * Whose plan it is. Metadata is only a claim: Better Auth lets a learner add their own to a Plus
 * checkout. A company's subscription is on the customer we made for it, which no learner's checkout
 * can use, and which stays with whoever paid when their page goes to someone else.
 */
async function findPayer(tx: TransactionClient, stripeCustomerId: string): Promise<string | null> {
  const company = await tx.query.organizations.findFirst({
    columns: { id: true },
    where: { stripeCustomerId },
  });

  return company?.id ?? null;
}

export function readCompanyId(object: { metadata: Stripe.Metadata | null }): string | null {
  return object.metadata?.kind === COMPANY_KIND ? (object.metadata.organizationId ?? null) : null;
}

function toRow(subscription: Stripe.Subscription) {
  const item = subscription.items.data[0];

  if (!item) {
    throw new Error(`Subscription ${subscription.id} has no items`);
  }

  return {
    cancelAt: subscription.cancel_at ? toDate(subscription.cancel_at) : null,
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    canceledAt: subscription.canceled_at ? toDate(subscription.canceled_at) : null,
    endedAt: subscription.ended_at ? toDate(subscription.ended_at) : null,
    periodEnd: toDate(item.current_period_end),
    periodStart: toDate(item.current_period_start),
    status: subscription.status,
    stripeCustomerId:
      typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id,
  };
}

/** Stripe is read inside the write, so it gets longer than a query alone. */
const READ_STRIPE = { timeoutMs: 30_000 };

/**
 * Makes our copy of a company's subscription match Stripe's, as it is now rather than as an event
 * saw it, and opens the bill of its period. Null for a subscription that isn't a company's.
 */
export async function saveCompanySubscription(
  subscriptionId: string,
): Promise<{ organizationId: string; subscription: Stripe.Subscription } | null> {
  const saved = await db.transaction(async (tx) => {
    await lockPlan(tx, subscriptionId);
    const subscription = await stripeClient.subscriptions.retrieve(subscriptionId);
    return readCompanyId(subscription) ? saveRead(tx, subscription) : null;
  }, READ_STRIPE);

  if (!saved) {
    return null;
  }

  const { changed, organizationId, subscription } = saved;

  if (changed) {
    revalidateCourseContent(sitePageTags(organizationId));
  }

  return { organizationId, subscription };
}

async function saveRead(tx: TransactionClient, subscription: Stripe.Subscription) {
  const row = toRow(subscription);
  const organizationId = await findPayer(tx, row.stripeCustomerId);

  if (!organizationId) {
    reportFailure("A subscription named a company it doesn't belong to", {
      tags: { "stripe.subscription": subscription.id },
    });

    return null;
  }

  const saved = await tx.query.subscriptions.findFirst({
    where: { provider: "stripe", stripeSubscriptionId: subscription.id },
  });

  // Kept for the plan's life, so a new price in Stripe is only for plans that start after it. Asked
  // before the bill's lock, which learners' starts wait for.
  const aiPriceMicros = saved?.aiPriceMicros ?? (await fetchAiPriceMicros(subscription));

  await lockBill(tx, organizationId);

  await (saved
    ? tx
        .update(tables.subscriptions)
        .set({ ...row, aiPriceMicros })
        .where(eq(tables.subscriptions.id, saved.id))
        .returning()
        .then(foundRow)
    : tx
        .insert(tables.subscriptions)
        .values({
          ...row,
          aiPriceMicros,
          billingInterval: "month",
          plan: COMPANY_PLAN.name,
          provider: "stripe",
          referenceId: organizationId,
          stripeSubscriptionId: subscription.id,
        })
        .returning()
        .then(foundRow));

  const period = await openPeriod(tx, { now: new Date(), organizationId });

  if (period && isUnpaid(subscription)) {
    await tx
      .insert(tables.brandBillNotices)
      .values([{ kind: "paymentFailed", periodId: period.id }])
      .onConflictDoNothing();
  }

  return {
    // An unpaid plan stops counting a week later with no event to say so, so each hourly look counts.
    changed:
      !saved || saved.status !== row.status || row.endedAt !== null || isUnpaid(subscription),
    organizationId,
    subscription,
  };
}
