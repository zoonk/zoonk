import {
  DEFAULT_PRICE_CURRENCY,
  PRICES,
  type PriceCurrency,
  getPriceCurrency,
  isPriceCurrency,
} from "@zoonk/core/schools/billing/prices";
import { getRequestCountry } from "@zoonk/utils/locale-request";

/** Every currency whose prices are pages of their own, which the proxy serves at the same address. */
export function listPricedCurrencies(): string[] {
  return Object.keys(PRICES).filter((currency) => currency !== DEFAULT_PRICE_CURRENCY);
}

/** From where the visitor is, as on zoonk.com. */
export function getVisitorCurrency(headers: Pick<Headers, "get">): PriceCurrency {
  return getPriceCurrency(getRequestCountry(headers));
}

export function findPricedCurrency(name: string): PriceCurrency | null {
  return isPriceCurrency(name) && name !== DEFAULT_PRICE_CURRENCY ? name : null;
}
