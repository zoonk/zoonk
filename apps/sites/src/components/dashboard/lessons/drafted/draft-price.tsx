import { useEstimatedPrice } from "@zoonk/brand-prices/price-lines";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";

/** What a press costs the company: nothing for the one draft it gets before it has a plan. */
export function useDraftPrice({ cents, isFree }: { cents: number; isFree: boolean }): string {
  const t = useExtracted();
  const price = useEstimatedPrice(useAppLocale());

  return isFree
    ? t({ description: "Where a price goes, for the first one.", message: "Free" })
    : price(cents);
}
