import { DEFAULT_CURRENCY, formatPrice } from "@zoonk/utils/currency";
import { useExtracted } from "next-intl";
import { BRAND_PRICES, type BrandAmounts } from "./amounts";

type PriceLine = { name: string; note?: string; price: string };

/** An estimate in the words every one uses, for what a press would cost. */
export function useEstimatedPrice(locale: string): (cents: number) => string {
  const t = useExtracted("brandPrices");

  return (cents) =>
    t({
      description: "[price-estimate] An estimated price, such as About $0.60.",
      message: "About {price}",
      values: { price: formatPrice(cents, DEFAULT_CURRENCY, locale) },
    });
}

/**
 * What a company pays, in the words every screen with a price uses. An approval passes the `amounts`
 * it signs.
 */
export function useBrandPriceLines(
  locale: string,
  amounts: BrandAmounts = BRAND_PRICES,
): {
  ai: PriceLine;
  lesson: PriceLine;
  /** `per` follows the amount in large type, where `name` would lead a list. */
  month: PriceLine & { per: string };
} {
  const t = useExtracted("brandPrices");
  const price = (cents: number) => formatPrice(cents, DEFAULT_CURRENCY, locale);
  const estimate = useEstimatedPrice(locale);

  return {
    ai: {
      name: t({
        description:
          "On a company's prices and its bill: what the AI that writes its lessons and answers its customers used.",
        message: "AI usage",
      }),
      note: t({
        description:
          "Under the price of AI usage on a company's prices. “We” is Zoonk: a lesson the company makes itself or with its own AI has no such cost. A lesson is written once, paid for once, and everyone who needs it gets the same one.",
        message:
          "For each lesson we write for your team or a job. You pay once, everyone reuses it.",
      }),
      price: estimate(amounts.newLessonAi),
    },
    lesson: {
      name: t({
        description:
          "On a company's prices: what it pays the first time each person completes one of its lessons.",
        message: "Each completed lesson",
      }),
      note: t({
        description:
          "Under the price of each completed lesson on a company's prices: the same person completing it again costs nothing, and neither does anyone who didn't agree to share their progress with the company.",
        message: "Once per person, only for people who share their progress with you",
      }),
      price: price(amounts.finishedLesson),
    },
    month: {
      name: t({
        description: "[monthly-price] On a company's prices: what its page costs each month.",
        message: "Monthly",
      }),
      per: t({
        description: "Beside a company's monthly price in large type: “$49 a month”.",
        message: "a month",
      }),
      price: price(amounts.month),
    },
  };
}
