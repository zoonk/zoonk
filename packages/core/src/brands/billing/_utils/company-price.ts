import "server-only";
import { stripeClient } from "@zoonk/auth/stripe/client";
import Stripe from "stripe";
import { MICROS_PER_CENT } from "./bill-amounts";
import { AI_PRICE_LOOKUP_KEY, COMPANY_PLAN, SUBSCRIPTION_CENTS } from "./company-plan";

export async function findPrices(lookupKeys: string[]): Promise<Map<string | null, Stripe.Price>> {
  const { data } = await stripeClient.prices.list({
    active: true,
    expand: ["data.currency_options"],
    lookup_keys: lookupKeys,
  });

  return new Map(data.map((price) => [price.lookup_key, price]));
}

/**
 * Refuses an amount that isn't a whole number of micros, which we'd bill as another. The error leaves
 * it out: what we ask for AI is private, and errors end up in logs.
 */
export function readAiPrice(price: Stripe.Price | undefined): { id: string; micros: number } {
  const micros =
    price?.unit_amount_decimal?.mul(Stripe.Decimal.from(MICROS_PER_CENT)).toNumber() ?? 0;

  if (price?.currency !== "usd" || micros <= 0 || !Number.isInteger(micros)) {
    throw new Error(`Stripe has no usable AI price at ${price?.id ?? AI_PRICE_LOOKUP_KEY}`);
  }

  return { id: price.id, micros };
}

/** The prices a checkout sells. Refuses one that isn't what every screen says or that can't be billed. */
export async function getCompanyPriceIds(): Promise<{ ai: string; month: string }> {
  const prices = await findPrices([COMPANY_PLAN.lookupKey, AI_PRICE_LOOKUP_KEY]);
  const month = prices.get(COMPANY_PLAN.lookupKey);
  const ai = readAiPrice(prices.get(AI_PRICE_LOOKUP_KEY));

  if (
    month?.unit_amount !== SUBSCRIPTION_CENTS ||
    month.currency !== "usd" ||
    month.recurring?.interval !== "month" ||
    month.recurring.interval_count !== 1
  ) {
    throw new Error(`Stripe has no $49 monthly price under ${COMPANY_PLAN.lookupKey}`);
  }

  return { ai: ai.id, month: month.id };
}

/**
 * What a plan pays for a dollar of our AI, in micros: the price its checkout named, or today's for a contract our
 * team gives and for a plan bought before checkouts named one.
 */
export async function fetchAiPriceMicros(priceId?: string): Promise<number> {
  const price = priceId
    ? await stripeClient.prices.retrieve(priceId)
    : (await findPrices([AI_PRICE_LOOKUP_KEY])).get(AI_PRICE_LOOKUP_KEY);

  return readAiPrice(price).micros;
}
