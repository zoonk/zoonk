import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { db } from "@zoonk/db";
import { isRunning } from "../../contracts/contract";
import { readContracts } from "../../contracts/read-contracts";
import { readBillTerms } from "./_utils/bill-terms";
import type Stripe from "stripe";

/**
 * A card's plan ends once the company's contract began, and nothing of the card changes before: a contract that's
 * taken back never touched it. Every event and the hourly run ask here, so one that Stripe didn't answer is asked
 * again. A late end charges no day twice, since the days are counted from the contract. True when it ended it.
 */
export async function followContract({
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
  const organizationIds = [organizationId];
  const contracts = await readContracts({ now: new Date(), organizationIds, product });

  if (!contracts.some((contract) => isRunning(contract))) {
    return false;
  }

  await stripeClient.subscriptions.cancel(id, { prorate: false });
  return true;
}
