import { getMonthlyPlusPrices } from "@/data/subscriptions/get-plus-prices";
import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { formatPrice } from "@zoonk/utils/currency";
import { getExtracted } from "next-intl/server";
import { VisitorPrice } from "./visitor-price";

/** What a month of Plus costs the visitor; nothing while the prices can't be read. */
export async function MonthlyPrice() {
  const [t, locale, { currency: market }, prices] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getExampleSet(),
    getMonthlyPlusPrices(),
  ]);

  return (
    <VisitorPrice
      market={market}
      per={t("per month")}
      prices={Object.fromEntries(
        Object.entries(prices).map(([currency, { amount }]) => [
          currency,
          formatPrice(amount, currency, locale),
        ]),
      )}
    />
  );
}
