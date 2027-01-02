import { type BillingPressAnswer } from "../billing-ask";
import type Stripe from "stripe";

export function toCheckout({ id, url }: Stripe.Checkout.Session): BillingPressAnswer {
  if (!url) {
    throw new Error(`Checkout ${id} has no page to open`);
  }

  return { returnTo: url, status: "done" };
}
