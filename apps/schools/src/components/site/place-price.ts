import { formatPrice } from "@zoonk/utils/currency";
import { type SupportedLocale } from "@zoonk/utils/locale";

const CENTS = 100;

/** An amount from the prices table, whose units are whole. */
export function formatPlacePrice({
  amount,
  currency,
  locale,
}: {
  amount: number;
  currency: string;
  locale: SupportedLocale;
}): string {
  return formatPrice(amount * CENTS, currency, locale);
}
