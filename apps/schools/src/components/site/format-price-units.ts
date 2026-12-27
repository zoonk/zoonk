import { type PriceCurrency } from "@zoonk/core/schools/billing/prices";
import { formatPrice, getMinorDigits } from "@zoonk/utils/currency";
import { type SupportedLocale } from "@zoonk/utils/locale";

/** An amount from the prices table, whose units are whole. */
export function formatPriceUnits({
  amount,
  currency,
  locale,
}: {
  amount: number;
  currency: PriceCurrency;
  locale: SupportedLocale;
}): string {
  return formatPrice(amount * 10 ** getMinorDigits(currency), currency, locale);
}
