"use client";

import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { timeZoneToCurrency } from "@zoonk/utils/currency";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { splitPrice } from "./price";

const SIGN = { fontSize: "1.5em", marginTop: "0.35em" };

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
  prices: Readonly<Record<string, string>>;
}) {
  const currency = useBrowserValue(readCurrency, () => market);
  const amount = prices[currency] ?? prices[market];

  if (!amount) {
    return null;
  }

  const { after, before, isLong, number } = splitPrice(amount);

  return (
    <p className="mt-5 flex items-end gap-2.5 leading-none">
      <span className="sr-only">{amount}</span>
      <span aria-hidden="true" className="flex items-start gap-1 font-semibold">
        {before && <span style={SIGN}>{before}</span>}
        <span
          className="tabular-nums"
          style={{
            fontSize: isLong ? "3.6em" : "5.4em",
            fontWeight: 730,
            letterSpacing: "-0.07em",
          }}
        >
          {number}
        </span>
        {after && <span style={SIGN}>{after}</span>}
      </span>
      <span className="text-muted-foreground pb-2 font-medium">{per}</span>
    </p>
  );
}
