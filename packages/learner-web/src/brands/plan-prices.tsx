import { type BrandAmounts } from "@zoonk/company-prices/brand-amounts";
import { useBrandPriceLines } from "@zoonk/company-prices/brand-price-lines";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PriceRows } from "./price-rows";

const ALL = ["month", "lesson", "ai"] as const;

export type PriceLineName = (typeof ALL)[number];

/** What the plan costs, in the words every screen with a price uses. An approval passes the amounts it signs. */
export function PlanPrices({
  amounts,
  lines = ALL,
}: {
  amounts?: BrandAmounts;
  lines?: readonly PriceLineName[];
}) {
  const prices = useBrandPriceLines(useAppLocale(), amounts);

  return (
    <PriceRows
      large
      rows={lines
        .map((line) => prices[line])
        .map(({ name, note, price }) => ({ amount: price, name, note }))}
    />
  );
}
