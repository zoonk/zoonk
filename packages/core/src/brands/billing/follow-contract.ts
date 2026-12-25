import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { prisma } from "@zoonk/db";
import { findRunAhead } from "../../companies/money/contract-runs";
import { readContractRuns } from "../../companies/money/find-live-plan";
import { readBillTerms } from "./_utils/bill-terms";
import type Stripe from "stripe";

/**
 * On a card's plan that ends because a contract starts, so we never undo an end its owner or our team chose. It
 * says whether its owner had canceled, which comes back if the contract never starts.
 */
const ENDS_FOR_CONTRACT = "endsForContract";
const WAS_CANCELED = "canceled";

function toStripeTime(moment: Date): number {
  return Math.floor(moment.getTime() / 1000);
}

/**
 * A card's plan ends the moment the company's contract starts. The contract alone decides that day, so our team
 * agrees on it once, and every event and the hourly run bring Stripe to it: one that didn't answer is asked again,
 * and a contract taken back leaves the card going. A late answer charges no day twice, since the days are counted
 * from the contract too. True when it changed something.
 */
export async function followContract({
  organizationId,
  subscription: {
    cancel_at: cancelAt,
    cancel_at_period_end: isCanceled,
    ended_at: endedAt,
    id,
    metadata,
  },
}: {
  organizationId: string;
  subscription: Stripe.Subscription;
}): Promise<boolean> {
  if (endedAt !== null) {
    return false;
  }

  const { planName } = await readBillTerms(prisma, organizationId);
  const now = new Date();
  const contract = findRunAhead(await readContractRuns(prisma, { organizationId, planName }), now);
  const mark = metadata[ENDS_FOR_CONTRACT];
  const isOurs = Boolean(mark);

  if (!contract) {
    if (isOurs && cancelAt !== null) {
      await stripeClient.subscriptions.update(id, {
        ...(mark === WAS_CANCELED ? { cancel_at_period_end: true } : { cancel_at: "" }),
        metadata: { [ENDS_FOR_CONTRACT]: "" },
      });
    }

    return isOurs && cancelAt !== null;
  }

  if (contract.startsAt <= now) {
    await stripeClient.subscriptions.cancel(id, { prorate: false });
    return true;
  }

  const endsAt = toStripeTime(contract.startsAt);

  if (cancelAt === endsAt || (cancelAt !== null && !isOurs && cancelAt < endsAt)) {
    return false;
  }

  await stripeClient.subscriptions.update(id, {
    cancel_at: endsAt,
    metadata: { [ENDS_FOR_CONTRACT]: mark || (isCanceled ? WAS_CANCELED : "yes") },
    proration_behavior: "none",
  });

  return true;
}
