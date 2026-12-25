import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { db } from "@zoonk/db";
import { readPlans } from "../../contracts/read-plans";
import { readBillTerms } from "./_utils/bill-terms";
import type Stripe from "stripe";

/**
 * A card that lost its days to a contract is over here whatever Stripe says, and we owe Stripe to cancel it. Every
 * event and the hourly run ask, until it answers, and after that contract ended too. True when it canceled one now.
 */
export async function cancelOverCard({
  organizationId,
  subscription: { ended_at: endedAt, id },
}: {
  organizationId: string;
  subscription: Stripe.Subscription;
}): Promise<boolean> {
  if (endedAt !== null) {
    return false;
  }

  const { product } = await readBillTerms(db, organizationId);
  const plans = await readPlans({ now: new Date(), organizationIds: [organizationId], product });
  const card = plans.cards.find(({ stripeSubscriptionId }) => stripeSubscriptionId === id);

  if (!card?.isOver) {
    return false;
  }

  await stripeClient.subscriptions.cancel(id, { prorate: false });
  return true;
}
