"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatPrice } from "@zoonk/utils/currency";

export function useMoney(currency: string): (cents: number) => string {
  const locale = useAppLocale();
  return (cents) => formatPrice(cents, currency, locale);
}
