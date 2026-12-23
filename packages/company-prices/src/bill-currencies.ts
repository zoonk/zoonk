import { DEFAULT_CURRENCY, countryToCurrency } from "@zoonk/utils/currency";

/** What a company can be billed in, whatever it pays for. */
export const BILL_CURRENCIES = ["usd", "brl", "eur", "gbp", "mxn"] as const;

export type BillCurrency = (typeof BILL_CURRENCIES)[number];

/**
 * Its country decides, and nobody picks: our Stripe account is Brazilian, so it can only charge a Brazilian card
 * in reais.
 */
export function getBillCurrency(country: string): BillCurrency {
  const local = countryToCurrency(country);
  return BILL_CURRENCIES.find((currency) => currency === local) ?? DEFAULT_CURRENCY;
}
