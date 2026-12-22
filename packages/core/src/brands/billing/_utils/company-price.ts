import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import { SUBSCRIPTION_CENTS } from "./bill-amounts";
import { COMPANY_PLAN } from "./company-plan";

/** Refuses a price that isn't what every screen says, instead of charging something else. */
export async function getCompanyPriceId(): Promise<string> {
  const { data } = await stripeClient.prices.list({
    active: true,
    lookup_keys: [COMPANY_PLAN.lookupKey],
  });

  const [price] = data;

  if (
    price?.unit_amount !== SUBSCRIPTION_CENTS ||
    price.currency !== "usd" ||
    price.recurring?.interval !== "month" ||
    price.recurring.interval_count !== 1
  ) {
    throw new Error(`Stripe has no $49 monthly price under ${COMPANY_PLAN.lookupKey}`);
  }

  return price.id;
}
