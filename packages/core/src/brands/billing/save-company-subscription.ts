import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { COMPANY_KIND } from "@zoonk/auth/stripe/company-events";
import { isUnpaid, toDate } from "@zoonk/auth/stripe/stop-web-plus";
import { type Subscription, prisma } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { sitePageTags } from "../sites/get-site";
import { COMPANY_PLAN } from "./_utils/company-plan";
import { lockBill } from "./_utils/lock-bill";
import { openPeriod } from "./_utils/period";
import type Stripe from "stripe";

/**
 * Metadata is only a claim: Better Auth lets a learner add their own to a Plus checkout. A company's
 * subscription is on the customer we made for that company, which no learner's checkout can use.
 */
async function isOnCompanyCustomer({
  customerId,
  organizationId,
}: {
  customerId: string;
  organizationId: string;
}): Promise<boolean> {
  const company = isUuid(organizationId)
    ? await prisma.organization.findUnique({
        select: { stripeCustomerId: true },
        where: { id: organizationId },
      })
    : null;

  return company?.stripeCustomerId === customerId;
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

/** Two events can read Stripe in one order and save in the other, so an older read changes nothing. */
function isOlder(row: ReturnType<typeof toRow>, saved: Subscription | null): boolean {
  return Boolean(
    saved && (saved.endedAt || (saved.periodStart && saved.periodStart > row.periodStart)),
  );
}

/**
 * Makes our copy of a company's subscription match Stripe's, as it is now rather than as an event
 * saw it, and opens the bill of its period. Null for a subscription that isn't a company's.
 */
export async function saveCompanySubscription(
  subscriptionId: string,
): Promise<{ organizationId: string; subscription: Stripe.Subscription } | null> {
  const subscription = await stripeClient.subscriptions.retrieve(subscriptionId);
  const organizationId = readCompanyId(subscription);

  if (!organizationId) {
    return null;
  }

  const row = toRow(subscription);

  if (!(await isOnCompanyCustomer({ customerId: row.stripeCustomerId, organizationId }))) {
    reportFailure("A subscription named a company it doesn't belong to", {
      tags: { "stripe.subscription": subscription.id },
    });

    return null;
  }

  const changed = await prisma.$transaction(async (tx) => {
    await lockBill(tx, organizationId);

    const saved = await tx.subscription.findFirst({
      where: { provider: "stripe", stripeSubscriptionId: subscription.id },
    });

    if (isOlder(row, saved)) {
      return false;
    }

    await (saved
      ? tx.subscription.update({ data: row, where: { id: saved.id } })
      : tx.subscription.create({
          data: {
            ...row,
            billingInterval: "month",
            plan: COMPANY_PLAN.name,
            provider: "stripe",
            referenceId: organizationId,
            stripeSubscriptionId: subscription.id,
          },
        }));

    const period = await openPeriod(tx, { now: new Date(), organizationId });

    if (period && isUnpaid(subscription)) {
      await tx.brandBillNotice.createMany({
        data: [{ kind: "paymentFailed", periodId: period.id }],
        skipDuplicates: true,
      });
    }

    // An unpaid plan stops counting a week later with no event to say so, so each hourly look counts.
    return !saved || saved.status !== row.status || row.endedAt !== null || isUnpaid(subscription);
  });

  if (changed) {
    revalidateCourseContent(sitePageTags(organizationId));
  }

  return { organizationId, subscription };
}
