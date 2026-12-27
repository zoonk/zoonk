import { canListPrices, extractPrice, listStripePrices } from "@zoonk/auth/stripe/prices";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { type SchoolPlanName } from "../plans/school-plan";
import { MADE_UP_PRICES } from "./made-up-prices";
import { type PriceTable, type Quote, findPrices, quoteMonth } from "./prices";
import type Stripe from "stripe";

/** The key that names each plan's price in Stripe, which is the only place its amounts are. */
export const PRICE_KEYS = {
  school: "schools_school_monthly",
  schoolAndLessons: "schools_lessons_monthly",
} as const satisfies Record<SchoolPlanName, string>;

type StripePlanPrices = Record<SchoolPlanName, Stripe.Price>;

/** Both as Stripe has them now. Throws while either is missing. */
async function readStripePrices(): Promise<StripePlanPrices> {
  const prices = await listStripePrices(Object.values(PRICE_KEYS));

  const find = (plan: SchoolPlanName) => {
    const price = prices.find(({ lookup_key: key }) => key === PRICE_KEYS[plan]);

    if (!price) {
      throw new Error(`Stripe has no price named ${PRICE_KEYS[plan]}`);
    }

    return price;
  };

  return { school: find("school"), schoolAndLessons: find("schoolAndLessons") };
}

/** Only the currencies both plans have, since a page shows them side by side. */
function toTable({ school, schoolAndLessons }: StripePlanPrices): PriceTable {
  const currencies = [DEFAULT_CURRENCY, ...Object.keys(school.currency_options ?? {})];

  return Object.fromEntries(
    currencies.flatMap((currency) => {
      const only = extractPrice(school, currency);
      const all = extractPrice(schoolAndLessons, currency);

      return only?.currency === currency && all?.currency === currency
        ? [[currency, { currency, school: only.amount, schoolAndLessons: all.amount }]]
        : [];
    }),
  );
}

/** What each plan costs now, in every currency. Throws when Stripe doesn't answer, so nobody keeps an empty one. */
export async function readPrices(): Promise<PriceTable> {
  return canListPrices() ? toTable(await readStripePrices()) : MADE_UP_PRICES;
}

/** A month in the price Stripe sells now, by its id: what a school that subscribes today pays from then on. */
export async function quoteInStripe({
  currency,
  plan,
  students,
}: {
  currency: string;
  plan: SchoolPlanName;
  students: number;
}): Promise<Quote & { priceId: string }> {
  const prices = await readStripePrices();
  const quote = quoteMonth({ plan, prices: findPrices(toTable(prices), currency), students });
  return { ...quote, priceId: prices[plan].id };
}
