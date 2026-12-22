import { DEFAULT_CURRENCY, formatPrice } from "@zoonk/utils/currency";
import { useExtracted } from "next-intl";
import { BRAND_PRICES } from "./amounts";

type PriceLine = { name: string; note?: string; price: string };

/** What a company pays, in the words every screen with a price uses. */
export function useBrandPriceLines(locale: string): Record<"ai" | "lesson" | "month", PriceLine> {
  const t = useExtracted("brandPrices");
  const price = (cents: number) => formatPrice(cents, DEFAULT_CURRENCY, locale);

  return {
    ai: {
      name: t({
        description:
          "On a company's prices and its bill: what the AI that writes its lessons and answers its customers used.",
        message: "AI usage",
      }),
      note: t({
        description:
          "Under the price of AI usage on a company's prices. A lesson is written once, paid for once, and everyone who needs it gets the same one.",
        message: "For each new lesson. You pay once, everyone reuses it.",
      }),
      price: t({
        description: "An estimated price, such as About $0.50.",
        message: "About {price}",
        values: { price: price(BRAND_PRICES.newLessonAi) },
      }),
    },
    lesson: {
      name: t({
        description:
          "On a company's prices: what it pays the first time each person finishes one of its lessons.",
        message: "Each finished lesson",
      }),
      note: t({
        description:
          "Under the price of each finished lesson on a company's prices: the same person finishing it again costs nothing.",
        message: "Once per person",
      }),
      price: price(BRAND_PRICES.finishedLesson),
    },
    month: {
      name: t({
        description: "On a company's prices: what its page costs each month.",
        message: "Monthly",
      }),
      price: price(BRAND_PRICES.month),
    },
  };
}
