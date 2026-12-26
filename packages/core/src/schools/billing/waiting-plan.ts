import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { readCardPlan } from "./card-plan";
import type Stripe from "stripe";

/** Bought and not paid yet, by a way to pay that takes days, such as a boleto. It isn't a plan until then. */
async function listWaiting(customer: string): Promise<Stripe.Subscription[]> {
  const { data } = await stripeClient.subscriptions.list({
    customer,
    expand: ["data.latest_invoice"],
    status: "incomplete",
  });

  return data.filter((subscription) => readCardPlan(subscription) !== null);
}

/** The page to pay the bill that waits. */
export async function readWaiting(customer: string): Promise<{ url: string } | null> {
  const [waiting] = await listWaiting(customer);
  const invoice = waiting?.latest_invoice;
  const url = typeof invoice === "string" ? null : invoice?.hosted_invoice_url;
  return url ? { url } : null;
}

/** Someone paying another way gives up the bill that waits, so it can't be paid too. */
export async function dropWaiting(customer: string): Promise<void> {
  const waiting = await listWaiting(customer);
  await Promise.all(waiting.map(({ id }) => stripeClient.subscriptions.cancel(id)));
}
