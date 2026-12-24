"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatPrice } from "@zoonk/utils/currency";

/** Cents of the company's own currency, as whoever reads them writes money. */
export function useMoney(currency: string): (cents: number) => string {
  const locale = useAppLocale();
  return (cents) => formatPrice(cents, currency, locale);
}
