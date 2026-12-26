import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { safeAsync } from "@zoonk/utils/error";

/**
 * An event and our hourly job can find the same thing to do at the same moment, and Stripe answers whoever asks second
 * that there's no such thing. What counts is that it's done.
 */
async function unlessDone(
  ask: () => Promise<unknown>,
  isDone: () => Promise<boolean>,
): Promise<void> {
  const { error } = await safeAsync(ask);

  if (error && !(await isDone())) {
    throw error;
  }
}

/**
 * Somebody can delete a customer in Stripe's dashboard, which ends its plan at once. Stripe refuses everything about one
 * after that: a page to pay on, a list of them, a bill.
 */
export async function isCustomerGone(customerId: string): Promise<boolean> {
  return (await stripeClient.customers.retrieve(customerId)).deleted === true;
}

/** Nothing goes back by itself: what a plan cost is on the bill we make for its days. */
export function cancelNow(subscriptionId: string): Promise<void> {
  return unlessDone(
    () => stripeClient.subscriptions.cancel(subscriptionId, { prorate: false }),
    async () => (await stripeClient.subscriptions.retrieve(subscriptionId)).ended_at !== null,
  );
}

/** Nobody can pay on it anymore. */
export function expireCheckout(sessionId: string): Promise<void> {
  return unlessDone(
    () => stripeClient.checkout.sessions.expire(sessionId),
    async () => (await stripeClient.checkout.sessions.retrieve(sessionId)).status !== "open",
  );
}

/** From here Stripe charges it by itself. */
export function sendInvoice(invoiceId: string): Promise<void> {
  return unlessDone(
    () => stripeClient.invoices.finalizeInvoice(invoiceId, { auto_advance: true }),
    async () => (await stripeClient.invoices.retrieve(invoiceId)).status !== "draft",
  );
}
