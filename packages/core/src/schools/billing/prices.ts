import { DEFAULT_CURRENCY, countryToCurrency } from "@zoonk/utils/currency";
import { type SchoolPlanName } from "../plans/school-plan";

/** A month's price for one student, in whole units of each currency. */
export const PRICES = {
  aud: { school: 3, schoolAndLessons: 9 },
  brl: { school: 8, schoolAndLessons: 25 },
  cad: { school: 3, schoolAndLessons: 8 },
  chf: { school: 2, schoolAndLessons: 6 },
  clp: { school: 1800, schoolAndLessons: 5500 },
  cop: { school: 5000, schoolAndLessons: 15_000 },
  dkk: { school: 14, schoolAndLessons: 42 },
  eur: { school: 2, schoolAndLessons: 6 },
  gbp: { school: 2, schoolAndLessons: 5 },
  hkd: { school: 16, schoolAndLessons: 48 },
  huf: { school: 700, schoolAndLessons: 2000 },
  ils: { school: 7, schoolAndLessons: 20 },
  inr: { school: 130, schoolAndLessons: 400 },
  isk: { school: 250, schoolAndLessons: 750 },
  jpy: { school: 300, schoolAndLessons: 900 },
  krw: { school: 2600, schoolAndLessons: 8000 },
  mxn: { school: 25, schoolAndLessons: 90 },
  nok: { school: 20, schoolAndLessons: 60 },
  nzd: { school: 4, schoolAndLessons: 11 },
  pln: { school: 8, schoolAndLessons: 24 },
  sek: { school: 20, schoolAndLessons: 60 },
  sgd: { school: 3, schoolAndLessons: 8 },
  try: { school: 80, schoolAndLessons: 250 },
  usd: { school: 2, schoolAndLessons: 6 },
  uyu: { school: 60, schoolAndLessons: 200 },
} as const satisfies Record<string, Record<SchoolPlanName, number>>;

export type PriceCurrency = keyof typeof PRICES;

export const DEFAULT_PRICE_CURRENCY = DEFAULT_CURRENCY satisfies PriceCurrency;

export function isPriceCurrency(currency: string): currency is PriceCurrency {
  return Object.hasOwn(PRICES, currency);
}

/** Schools pay in pesos there, and a learner's Plus has no price in them. */
const COLOMBIA = "CO";

/** What a country pays in, from its ISO code or a place inside it, such as `BR-SC`. */
export function getPriceCurrency(place: string): PriceCurrency {
  const country = place.slice(0, "XX".length).toUpperCase();
  const currency = country === COLOMBIA ? "cop" : countryToCurrency(country);
  return isPriceCurrency(currency) ? currency : DEFAULT_PRICE_CURRENCY;
}

/** A month for a school of this size: what each student costs, and the bill. */
export function getMonthPrice({
  currency,
  plan,
  students,
}: {
  currency: PriceCurrency;
  plan: SchoolPlanName;
  students: number;
}) {
  const student = PRICES[currency][plan];
  return { bill: student * students, student };
}
