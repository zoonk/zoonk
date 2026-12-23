import { DEFAULT_CURRENCY, formatPrice } from "@zoonk/utils/currency";
import { useExtracted } from "next-intl";

/** An estimate in the words every one uses, for what a press would cost. */
export function useEstimatedPrice(
  locale: string,
  currency: string = DEFAULT_CURRENCY,
): (cents: number) => string {
  const t = useExtracted("companyPrices");

  return (cents) =>
    t({
      description: "[price-estimate] An estimated price, such as About $0.60.",
      message: "About {price}",
      values: { price: formatPrice(cents, currency, locale) },
    });
}
