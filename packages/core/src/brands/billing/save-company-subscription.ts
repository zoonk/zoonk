import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { COMPANY_KIND } from "@zoonk/auth/stripe/company-events";
import { isUnpaid, toDate } from "@zoonk/auth/stripe/stop-web-plus";
import { type TransactionClient, db, eq, foundRow, tables } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { pauseCard, resumeCard } from "../../companies/money/card-pause";
import { type Card } from "../../contracts/card";
import { readPlans } from "../../contracts/read-plans";
import { getTeamsTag } from "../../teams/access/run-teams-capability";
import { fixTeamsCurrency } from "../../teams/money/_utils/teams-bill-settings";
import { PERSON_CENTS_KEY } from "../../teams/money/_utils/teams-plan";
import { sitePageTags } from "../sites/get-site";
import { readBillTerms } from "./_utils/bill-terms";
import { lockBill, lockPlan } from "./_utils/lock-bill";
import { openCardMonths, openPeriod } from "./_utils/period";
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

export type SavedSubscription = {
  /** Null until its first payment goes through, which our days start with. */
  card: Card | null;
  /** False for one we first hear of when its days are over: nobody ever got in with it. */
  isKept: boolean;
  organizationId: string;
  subscription: Stripe.Subscription;
};

/**
 * Makes our copy of a company's subscription match Stripe's, as it is now rather than as an event
 * saw it, and opens the bills of its months. Null for a subscription that isn't a company's.
 */
export async function saveCompanySubscription(
  subscriptionId: string,
): Promise<SavedSubscription | null> {
  const saved = await db.transaction(async (tx) => {
    await lockPlan(tx, subscriptionId);
    const subscription = await stripeClient.subscriptions.retrieve(subscriptionId);
    return readCompanyId(subscription) ? saveRead(tx, subscription) : null;
  }, READ_STRIPE);

  if (saved?.changed) {
    const { organizationId } = saved;
    revalidateCourseContent([...sitePageTags(organizationId), getTeamsTag(organizationId)]);
  }

  return saved;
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
  const { periodStart: startsAt, status } = toRow(subscription);
  const month = { now, startsAt, status, subscriptionId: card.id };

  await openCardMonths(tx, {
    anchor: toDate(subscription.billing_cycle_anchor),
    card,
    personCents: readPersonCents(subscription),
  });

  if (isUnpaid(subscription)) {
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
): Promise<(SavedSubscription & { changed: boolean }) | null> {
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

  const now = new Date();
  const plans = { db: tx, now, organizationIds: [organizationId], product: terms.product };

  if (!saved) {
    const heard = {
      ...row,
      brandPeriods: [],
      id: subscription.id,
      plan: terms.planName,
      referenceId: organizationId,
      stripeSubscriptionId: subscription.id,
    };

    const card = foundRow((await readPlans({ ...plans, heard })).cards.at(-1));

    if (card.isOver && (card.isTaken || terms.product === "teams")) {
      return { card, changed: false, isKept: false, organizationId, subscription };
    }
  }

  const isTeams = terms.product === "teams";

  if (isTeams) {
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

  const { cards } = await readPlans(plans);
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
    isKept: true,
    organizationId,
    subscription,
  };
}
