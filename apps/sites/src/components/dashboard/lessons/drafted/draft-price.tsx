import { useEstimatedPrice } from "@zoonk/company-prices/estimated-price";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";

export function useDraftPrice({ cents, isFree }: { cents: number; isFree: boolean }): string {
  const t = useExtracted();
  const price = useEstimatedPrice(useAppLocale());

  return isFree
    ? t({
        description: "[free-price] Where a price goes, for the first one.",
        id: "freePrice",
        message: "Free",
      })
    : price(cents);
}
