import { BILLING_CURRENCIES, DEFAULT_CURRENCY, countryToCurrency } from "@zoonk/utils/currency";
import { type SchoolPlanName } from "../plans/school-plan";

/** Schools pay in pesos there, and a learner's Plus has no price in them. */
const COLOMBIA = "CO";
const COLOMBIAN_PESO = "cop";

/** What a country may pay in. One that Stripe has no price in pays in dollars. */
export const PRICE_CURRENCIES: readonly string[] = [...BILLING_CURRENCIES, COLOMBIAN_PESO];

/** What a country pays in, from its ISO code or a place inside it, such as `BR-SC`. */
export function getPriceCurrency(place: string): string {
  const country = place.slice(0, "XX".length).toUpperCase();
  return country === COLOMBIA ? COLOMBIAN_PESO : countryToCurrency(country);
}

/** A month of one student in each plan, in the currency's smallest unit. */
export type PlanPrices = Readonly<Record<SchoolPlanName, number>> & { currency: string };

/** Both plans in every currency Stripe has them in. */
export type PriceTable = Readonly<Record<string, PlanPrices>>;

/** The prices in this currency, or in dollars where there are none. */
export function findPrices(table: PriceTable, currency: string): PlanPrices {
  const prices = table[currency] ?? table[DEFAULT_CURRENCY];

  if (!prices) {
    throw new Error("Zoonk for Schools has no price in dollars");
  }

  return prices;
}

export type Quote = {
  /** A month, in the currency's smallest unit. */
  amount: number;
  currency: string;
  perStudent: number;
  plan: SchoolPlanName;
  students: number;
};

/** What a month costs a school this size. One with nobody in it yet pays for one student, and brings the rest. */
export function quoteMonth({
  plan,
  prices,
  students: counted,
}: {
  plan: SchoolPlanName;
  prices: PlanPrices;
  students: number;
}): Quote {
  const students = Math.max(1, counted);
  const { currency, [plan]: perStudent } = prices;
  return { amount: perStudent * students, currency, perStudent, plan, students };
}
