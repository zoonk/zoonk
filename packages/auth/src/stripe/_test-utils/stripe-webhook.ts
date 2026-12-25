import { randomUUID } from "node:crypto";
import { guestAuth } from "../../guests/_test-utils/guest-auth";
import type Stripe from "stripe";

const MONTH_SECONDS = 30 * 86_400;

/** A monthly Plus subscription with only the fields the webhook reads. */
export function stripeSubscription({
  cancelAtPeriodEnd = false,
  id = `sub_${randomUUID()}`,
  customer = `cus_${id}`,
  metadata = {},
  status = "active",
}: {
  cancelAtPeriodEnd?: boolean;
  customer?: string;
  id?: string;
  metadata?: Record<string, string>;
  status?: Stripe.Subscription.Status;
}) {
  const now = Math.floor(Date.now() / 1000);

  return {
    cancel_at: null,
    cancel_at_period_end: cancelAtPeriodEnd,
    canceled_at: cancelAtPeriodEnd || status === "canceled" ? now : null,
    customer,
    ended_at: status === "canceled" ? now : null,
    id,
    items: {
      data: [
        {
          current_period_end: now + MONTH_SECONDS,
          current_period_start: now,
          id: `si_${id}`,
          price: { id: "price_plus", lookup_key: "plus_monthly", recurring: { interval: "month" } },
          quantity: 1,
        },
      ],
    },
    metadata,
    object: "subscription",
    status,
  };
}

/** The event itself comes from the test's `constructEventAsync` mock. */
export function postStripeWebhook() {
  return guestAuth.handler(
    new Request("http://localhost:3000/api/auth/stripe/webhook", {
      body: "{}",
      headers: { "stripe-signature": "signed" },
      method: "POST",
    }),
  );
}
