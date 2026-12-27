import { type PriceInfo } from "@zoonk/utils/currency";
import { getEnvironment, isLocalhostSupported } from "@zoonk/utils/environment";
import { stripeClient } from "./client";
import type Stripe from "stripe";

/** A price in this currency, or in its own where it has none. */
export function extractPrice(price: Stripe.Price, targetCurrency: string): PriceInfo | null {
  const currencyOption = price.currency_options?.[targetCurrency];

  if (currencyOption?.unit_amount !== undefined && currencyOption.unit_amount !== null) {
    return { amount: currencyOption.unit_amount, currency: targetCurrency };
  }

  if (price.unit_amount !== undefined && price.unit_amount !== null) {
    return { amount: price.unit_amount, currency: price.currency };
  }

  return null;
}

export type StripePriceTable = Record<string, Record<string, PriceInfo>>;

function getPricesByCurrency(price: Stripe.Price, currencies: readonly string[]) {
  return Object.fromEntries(
    currencies.flatMap((currency) => {
      const target = currency.toLowerCase();
      const info = extractPrice(price, target);
      return info ? [[target, info]] : [];
    }),
  );
}

/** E2E, previews and local runs work without a Stripe key. Production without one fails. */
export function canListPrices(): boolean {
  const hasKey = Boolean(process.env.STRIPE_SECRET_KEY || process.env.STRIPE_PRICES_KEY);
  const mayGoWithout = isLocalhostSupported() || process.env.VERCEL_ENV === "preview";
  return getEnvironment() !== "e2e" && (hasKey || !mayGoWithout);
}

/** The price each key names now, in every currency it has. */
export async function listStripePrices(lookupKeys: string[]): Promise<Stripe.Price[]> {
  const { data } = await stripeClient.prices.list({
    expand: ["data.currency_options"],
    lookup_keys: lookupKeys,
  });

  return data;
}

export async function getStripePriceTable(
  lookupKeys: string[],
  currencies: readonly string[],
): Promise<StripePriceTable> {
  if (lookupKeys.length === 0 || !canListPrices()) {
    return {};
  }

  const prices = await listStripePrices(lookupKeys);

  return Object.fromEntries(
    prices.flatMap((price) =>
      price.lookup_key ? [[price.lookup_key, getPricesByCurrency(price, currencies)]] : [],
    ),
  );
}

export async function getStripePrices(
  lookupKeys: string[],
  currency: string,
): Promise<Map<string, PriceInfo>> {
  const table = await getStripePriceTable(lookupKeys, [currency]);
  const target = currency.toLowerCase();

  return new Map(
    Object.entries(table).flatMap(([lookupKey, byCurrency]) => {
      const info = byCurrency[target];
      return info ? [[lookupKey, info] as const] : [];
    }),
  );
}
