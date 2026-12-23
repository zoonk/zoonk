import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { DEFAULT_CURRENCY, formatPrice } from "@zoonk/utils/currency";

/** An amount of US cents, as this reader writes money. */
export function usePrice(): (cents: number) => string {
  const locale = useAppLocale();
  return (cents) => formatPrice(cents, DEFAULT_CURRENCY, locale);
}
