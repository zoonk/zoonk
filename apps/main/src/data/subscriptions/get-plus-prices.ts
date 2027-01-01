import "server-only";
import { type StripePriceTable, getStripePriceTable } from "@zoonk/auth/stripe/prices";
import { BILLING_CURRENCIES, type PriceInfo } from "@zoonk/utils/currency";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { PLUS_PLAN } from "@zoonk/utils/subscription";
import { cacheLife } from "next/cache";

/** Provider errors escape, so an outage is never cached as an empty table. */
async function getCachedPlusPriceTable(): Promise<StripePriceTable> {
  "use cache";

  return getStripePriceTable([PLUS_PLAN.lookupKey, PLUS_PLAN.annualLookupKey], BILLING_CURRENCIES);
}

function reportPriceFailure(error: Error) {
  reportFailure("Couldn't read Plus prices from Stripe", { error });
}

/**
 * What a month of Plus costs in every currency we bill, for the public pages that are the same
 * everywhere. It lasts as long as they do, so none of them is written again every few minutes for a
 * price that rarely changes: a new one reaches them with the next release.
 */
export async function getMonthlyPlusPrices(): Promise<Record<string, PriceInfo>> {
  "use cache";

  const { data, error } = await safeAsync(() =>
    getStripePriceTable([PLUS_PLAN.lookupKey], BILLING_CURRENCIES),
  );

  if (error) {
    reportPriceFailure(error);
  }

  const prices = data?.[PLUS_PLAN.lookupKey];

  if (!prices) {
    // A page drawn without its price is drawn again soon.
    cacheLife("minutes");
    return {};
  }

  cacheLife("catalog");
  return prices;
}

/** Null while Stripe is unavailable; that fallback lives outside the cache, so a later render reads it again. */
export async function getPlusPrices(
  currency: string,
): Promise<{ monthlyPrice: PriceInfo | null; yearlyPrice: PriceInfo | null }> {
  const { data, error } = await safeAsync(() => getCachedPlusPriceTable());

  if (error) {
    reportPriceFailure(error);
  }

  return {
    monthlyPrice: data?.[PLUS_PLAN.lookupKey]?.[currency] ?? null,
    yearlyPrice: data?.[PLUS_PLAN.annualLookupKey]?.[currency] ?? null,
  };
}
