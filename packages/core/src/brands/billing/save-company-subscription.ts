import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { COMPANY_KIND } from "@zoonk/auth/stripe/company-events";
import { getLatestInvoice, isUnpaid, toDate } from "@zoonk/auth/stripe/stop-web-plus";
import { type TransactionClient, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { pauseCard, resumeCard } from "../../companies/money/card-pause";
import { type Card } from "../../contracts/card";
import { readPlans } from "../../contracts/read-plans";
import { getTeamsTag } from "../../teams/access/run-teams-capability";
import { fixTeamsCurrency } from "../../teams/money/_utils/teams-bill-settings";
import { PERSON_CENTS_KEY } from "../../teams/money/_utils/teams-plan";
import { sitePageTags } from "../sites/get-site";
import { readBillTerms } from "./_utils/bill-terms";
import { openCardMonths } from "./_utils/card-months";
import { fetchAiPriceMicros } from "./_utils/company-price";
import { lockBill, lockPlan } from "./_utils/lock-bill";
import { openPeriod } from "./_utils/period";
import { getStripeId } from "./_utils/stripe-id";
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

const UNCONFIRMED = new Set(["incomplete", "incomplete_expired"]);

/**
 * When its first payment went through, which its days start with: a bank can take a day to confirm it. Null when it
 * never did, though Stripe calls one like that canceled too once somebody cancels it.
 */
function findFirstWorked(subscription: Stripe.Subscription): Date | null {
  const { start_date: start, status } = subscription;
  const first = getLatestInvoice(subscription);

  if (UNCONFIRMED.has(status)) {
    return null;
  }

  // Only its first month says it. After that it worked, since another month came.
  if (first?.billing_reason !== "subscription_create") {
    return toDate(start);
  }

  const { paid_at: paidAt } = first.status_transitions;
  return first.status === "paid" || status !== "canceled" ? toDate(paidAt ?? start) : null;
}

function toRow(subscription: Stripe.Subscription, known: Date | null) {
  const startedAt = known ?? findFirstWorked(subscription);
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
    startedAt,
    // One that never worked has no day here, whatever Stripe calls it since.
    status:
      startedAt || UNCONFIRMED.has(subscription.status)
        ? subscription.status
        : "incomplete_expired",
    stripeCustomerId:
      typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id,
  };
}

/** Stripe is read inside the write, so it gets longer than a query alone. */
const READ_STRIPE = { timeoutMs: 30_000 };

export type SavedSubscription = {
  /** Null until its first payment goes through, which our days start with. */
  card: Card | null;
  /** Nobody ever got in with it, so it's asked for nothing and what it cost goes back. */
  isUnused: boolean;
  organizationId: string;
  subscription: Stripe.Subscription;
};

/** It says it's a company's, and no company of ours has its customer. */
type Unplaced = { organizationId: null; subscription: Stripe.Subscription };

/**
 * Makes our copy of a company's subscription match Stripe's, as it is now rather than as an event
 * saw it, and opens the bills of its months. Null for a subscription that isn't a company's.
 */
export async function saveCompanySubscription(
  subscriptionId: string,
): Promise<SavedSubscription | Unplaced | null> {
  const saved = await db.transaction(async (tx) => {
    await lockPlan(tx, subscriptionId);

    const subscription = await stripeClient.subscriptions.retrieve(subscriptionId, {
      expand: ["latest_invoice"],
    });

    return readCompanyId(subscription) ? saveRead(tx, subscription) : null;
  }, READ_STRIPE);

  if (saved?.organizationId && saved.changed) {
    const { organizationId } = saved;
    revalidateCourseContent([...sitePageTags(organizationId), getTeamsTag(organizationId)]);
  }

  return saved;
}

/** Null when it wasn't bought on a page of ours. */
async function findPageOpening(subscription: string): Promise<Date | null> {
  const { data } = await stripeClient.checkout.sessions.list({ limit: 1, subscription });
  return data[0] ? toDate(data[0].created) : null;
}

/** Agreed at the checkout, so a price that changes later isn't theirs. */
function readPersonCents({ metadata }: Stripe.Subscription): number | undefined {
  const cents = metadata[PERSON_CENTS_KEY];
  return cents === undefined ? undefined : Number(cents);
}

/** Its months until its last day here, then whether each was paid: late or twice, the news ends in the same place. */
async function followTeamsMonths(
  tx: TransactionClient,
  { card, now, subscription }: { card: Card; now: Date; subscription: Stripe.Subscription },
): Promise<void> {
  const { id: subscriptionId, periodStart } = card;
  const { status } = subscription;
  const month = { now, startsAt: foundRow(periodStart), status, subscriptionId };

  await openCardMonths(tx, {
    card,
    currency: subscription.currency,
    personCents: readPersonCents(subscription),
    subscription: subscription.id,
  });

  if (isUnpaid(subscription) || status === "paused") {
    await pauseCard(tx, month);
  } else if (status === "active" || status === "trialing") {
    await resumeCard(tx, month);
  }
}

async function noteFailure(
  tx: TransactionClient,
  { startsAt, subscriptionId }: { startsAt: Date; subscriptionId: string },
): Promise<void> {
  const period = await tx.query.brandPeriods.findFirst({
    columns: { id: true },
    where: { startsAt: { eq: startsAt }, subscriptionId },
  });

  if (period) {
    await tx
      .insert(tables.brandBillNotices)
      .values([{ kind: "paymentFailed", periodId: period.id }])
      .onConflictDoNothing();
  }
}

async function saveRead(
  tx: TransactionClient,
  subscription: Stripe.Subscription,
): Promise<(SavedSubscription & { changed: boolean }) | Unplaced> {
  const saved = await tx.query.subscriptions.findFirst({
    where: { provider: "stripe", stripeSubscriptionId: subscription.id },
  });

  // One we know stays whose it was, also once they have another customer.
  const organizationId =
    saved?.referenceId ?? (await findPayer(tx, foundRow(getStripeId(subscription.customer))));

  if (!organizationId) {
    return { organizationId: null, subscription };
  }

  // Kept for the plan's life, so a new price in Stripe is only for plans that start after it. Asked
  // before the bill's lock, which learners' starts wait for.
  const aiPriceMicros =
    saved?.aiPriceMicros ?? (await fetchAiPriceMicros(subscription.metadata.aiPriceId));

  await lockBill(tx, organizationId);
  const terms = await readBillTerms(tx, organizationId);

  const row = toRow(subscription, saved?.startedAt ?? null);
  const now = new Date();
  const isTeams = terms.product === "teams";

  if (isTeams) {
    await fixTeamsCurrency(tx, { currency: subscription.currency, organizationId });
  }

  const { id: subscriptionId } = await (saved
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
          pageOpenedAt: isTeams ? await findPageOpening(subscription.id) : null,
          plan: terms.planName,
          provider: "stripe",
          referenceId: organizationId,
          stripeSubscriptionId: subscription.id,
        })
        .returning()
        .then(foundRow));

  const { cards } = await readPlans({
    db: tx,
    now,
    organizationIds: [organizationId],
    product: terms.product,
  });

  const card = cards.find(({ id }) => id === subscriptionId) ?? null;
  const unpaid = isUnpaid(subscription);

  if (card && isTeams) {
    await followTeamsMonths(tx, { card, now, subscription });
  } else if (card && !card.isOver) {
    await openPeriod(tx, { now, organizationId });
  }

  if (unpaid) {
    await noteFailure(tx, { startsAt: row.periodStart, subscriptionId });
  }

  return {
    card,
    // An unpaid plan stops counting a week later with no event to say so, so each hourly look counts.
    changed: !saved || saved.status !== row.status || row.endedAt !== null || unpaid,
    isUnused:
      (await tx.$count(tables.brandPeriods, matching.brandPeriods({ subscriptionId }))) === 0,
    organizationId,
    subscription,
  };
}
