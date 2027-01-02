import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { refundLatestPayment, toDate } from "@zoonk/auth/stripe/stop-web-plus";
import { getStripeId } from "./stripe-id";
import type Stripe from "stripe";

/**
 * Gives back what the plan's latest month cost, once. Usage of the month before that shares its
 * invoice was used, so it stays paid.
 */
export async function refundMonth({
  paidAfter,
  subscription,
}: {
  /** Leaves alone what was paid before. */
  paidAfter?: Date;
  subscription: Stripe.Subscription;
}): Promise<void> {
  const invoiceId = getStripeId(subscription.latest_invoice);

  const invoice = invoiceId
    ? await stripeClient.invoices.retrieve(invoiceId, { expand: ["payments"] })
    : null;

  const payment = invoice?.payments?.data.find(({ status }) => status === "paid");
  const paidAt = payment?.status_transitions.paid_at;

  if (!invoice || !payment || (paidAfter && (!paidAt || toDate(paidAt) <= paidAfter))) {
    return;
  }

  const usage = invoice.lines.data
    .filter((line) => line.metadata.periodId)
    .reduce((sum, line) => sum + line.amount, 0);

  await refundLatestPayment({
    owed: (payment.amount_paid ?? 0) - usage,
    subscription: { ...subscription, latest_invoice: invoice },
  });
}
