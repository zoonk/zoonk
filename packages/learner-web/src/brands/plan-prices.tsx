import { useBrandPriceLines } from "@zoonk/brand-prices/price-lines";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PriceRows } from "./price-rows";

/** What the plan costs, in the words every screen with a price uses. */
export function PlanPrices() {
  const { ai, lesson, month } = useBrandPriceLines(useAppLocale());

  return (
    <PriceRows
      rows={[month, lesson, ai].map(({ name, note, price }) => ({ amount: price, name, note }))}
    />
  );
}
