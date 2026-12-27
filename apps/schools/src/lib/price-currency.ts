import { PRICE_CURRENCIES, getPriceCurrency } from "@zoonk/core/schools/billing/prices";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { getRequestCountry } from "@zoonk/utils/locale-request";

/** Every currency whose prices are pages of their own, which the proxy serves at the same address. */
export function listPricedCurrencies(): string[] {
  return PRICE_CURRENCIES.filter((currency) => currency !== DEFAULT_CURRENCY);
}

/** From where the visitor is, as on zoonk.com. */
export function getVisitorCurrency(headers: Pick<Headers, "get">): string {
  return getPriceCurrency(getRequestCountry(headers));
}

export function findPricedCurrency(name: string): string | null {
  return listPricedCurrencies().includes(name) ? name : null;
}
