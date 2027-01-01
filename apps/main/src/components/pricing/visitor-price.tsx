"use client";

import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { timeZoneToCurrency } from "@zoonk/utils/currency";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { Price } from "./price";

function readCurrency(): string {
  return timeZoneToCurrency(getLocalTimeZone());
}

/** One page is served everywhere, so it's written with its market's price and the browser shows its visitor's. */
export function VisitorPrice({
  market,
  per,
  prices,
}: {
  market: string;
  per: string;
  /** The formatted price in each currency. */
  prices: Readonly<Record<string, string>>;
}) {
  const currency = useBrowserValue(readCurrency, () => market);
  const amount = prices[currency] ?? prices[market];

  return amount ? <Price amount={amount} per={per} /> : null;
}
