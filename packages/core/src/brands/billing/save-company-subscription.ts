import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { COMPANY_KIND } from "@zoonk/auth/stripe/company-events";
import { isUnpaid, toDate } from "@zoonk/auth/stripe/stop-web-plus";
import { type TransactionClient, db, eq, foundRow, tables } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { openLateMonth, pauseCard, resumeCard } from "../../companies/money/card-pause";
import { isRunning } from "../../contracts/contract";
import { lockPlanDays } from "../../contracts/held-plans";
import { readContracts } from "../../contracts/read-contracts";
import { getTeamsTag } from "../../teams/access/run-teams-capability";
import { fixTeamsCurrency } from "../../teams/money/_utils/teams-bill-settings";
import { PERSON_CENTS_KEY } from "../../teams/money/_utils/teams-plan";
import { sitePageTags } from "../sites/get-site";
import { type BillTerms, readBillTerms } from "./_utils/bill-terms";
import { lockBill, lockPlan } from "./_utils/lock-bill";
import { openPeriod } from "./_utils/period";
import { refundMonth } from "./_utils/refund-month";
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
    startedAt: toDate(subscription.start_date),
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

  if (saved === "alreadyEnded") {
    return null;
  }

  if (saved === "underContract") {
    // The money first: a run that dies here finds the plan still going, and gives nothing back twice.
    await refundMonth({ subscription: await stripeClient.subscriptions.retrieve(subscriptionId) });
    await stripeClient.subscriptions.cancel(subscriptionId, { prorate: false });

    reportFailure("A company with a contract paid by card too, so the card's plan was stopped", {
      tags: { "stripe.subscription": subscriptionId },
    });

    return null;
  }

  const { changed, organizationId, subscription } = saved;

  if (changed) {
    revalidateCourseContent([...sitePageTags(organizationId), getTeamsTag(organizationId)]);
  }

  return { organizationId, subscription };
}

/** Agreed at the checkout, so a price that changes later isn't theirs. */
function readPersonCents({ metadata }: Stripe.Subscription): number | undefined {
  const cents = metadata[PERSON_CENTS_KEY];
  return cents === undefined ? undefined : Number(cents);
}

/**
 * Whether it was paid on a day a contract had, as from a page left open. It never has a day, so it isn't kept, now or
 * when we hear of it after that contract ended.
 */
async function isUnderContract(
  tx: TransactionClient,
  {
    organizationId,
    startedAt,
    terms,
  }: { organizationId: string; startedAt: Date; terms: BillTerms },
): Promise<boolean> {
  await lockPlanDays(tx, { headId: organizationId, product: terms.product });

  const contracts = await readContracts({
    db: tx,
    now: startedAt,
    organizationIds: [organizationId],
    product: terms.product,
  });

  return contracts.some((contract) => isRunning(contract));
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

  await lockBill(tx, organizationId);
  const terms = await readBillTerms(tx, organizationId);

  const saved = await tx.query.subscriptions.findFirst({
    where: { provider: "stripe", stripeSubscriptionId: subscription.id },
  });

  if (!saved && (await isUnderContract(tx, { organizationId, startedAt: row.startedAt, terms }))) {
    return row.endedAt ? ("alreadyEnded" as const) : ("underContract" as const);
  }

  if (terms.product === "teams") {
    await fixTeamsCurrency(tx, { currency: subscription.currency, organizationId });
  }

  const { id: subscriptionId } = await (saved
    ? tx
        .update(tables.subscriptions)
        .set(row)
        .where(eq(tables.subscriptions.id, saved.id))
        .returning()
        .then(foundRow)
    : tx
        .insert(tables.subscriptions)
        .values({
          ...row,
          billingInterval: "month",
          plan: terms.planName,
          provider: "stripe",
          referenceId: organizationId,
          stripeSubscriptionId: subscription.id,
        })
        .returning()
        .then(foundRow));

  const now = new Date();
  const unpaid = isUnpaid(subscription);
  const isTeams = terms.product === "teams";
  const card = { now, startsAt: row.periodStart, status: row.status, subscriptionId };
  const isPaid = row.status === "active" || row.status === "trialing";
  const hasReopened = isTeams && isPaid && (await resumeCard(tx, card));

  const period = await openPeriod(tx, {
    // It had the plan as the month began, however late we hear that it failed.
    now: isTeams && unpaid ? row.periodStart : now,
    organizationId,
    personCents: readPersonCents(subscription),
  });

  if (hasReopened) {
    await openLateMonth(tx, card);
  }

  if (isTeams && unpaid) {
    await pauseCard(tx, card);
  }

  if (period && unpaid) {
    await tx
      .insert(tables.brandBillNotices)
      .values([{ kind: "paymentFailed", periodId: period.id }])
      .onConflictDoNothing();
  }

  return {
    // An unpaid plan stops counting a week later with no event to say so, so each hourly look counts.
    changed: !saved || saved.status !== row.status || row.endedAt !== null || unpaid,
    organizationId,
    subscription,
  };
}
