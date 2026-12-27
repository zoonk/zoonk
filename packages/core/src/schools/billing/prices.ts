import { DEFAULT_CURRENCY, countryToCurrency } from "@zoonk/utils/currency";
import { type SchoolPlanName } from "../plans/school-plan";

/** A month's price for one student, in whole units of each currency. */
export const PRICES = {
  aud: { school: 1, schoolAndLessons: 4 },
  brl: { school: 4, schoolAndLessons: 15 },
  cad: { school: 1, schoolAndLessons: 4 },
  chf: { school: 1, schoolAndLessons: 3 },
  clp: { school: 800, schoolAndLessons: 2400 },
  cop: { school: 1500, schoolAndLessons: 6000 },
  dkk: { school: 7, schoolAndLessons: 20 },
  eur: { school: 1, schoolAndLessons: 3 },
  gbp: { school: 1, schoolAndLessons: 2 },
  hkd: { school: 8, schoolAndLessons: 24 },
  huf: { school: 300, schoolAndLessons: 950 },
  ils: { school: 3, schoolAndLessons: 9 },
  inr: { school: 80, schoolAndLessons: 240 },
  isk: { school: 120, schoolAndLessons: 360 },
  jpy: { school: 150, schoolAndLessons: 450 },
  krw: { school: 1300, schoolAndLessons: 4000 },
  mxn: { school: 10, schoolAndLessons: 40 },
  nok: { school: 9, schoolAndLessons: 28 },
  nzd: { school: 2, schoolAndLessons: 5 },
  pln: { school: 4, schoolAndLessons: 11 },
  sek: { school: 10, schoolAndLessons: 30 },
  sgd: { school: 1, schoolAndLessons: 4 },
  try: { school: 45, schoolAndLessons: 140 },
  usd: { school: 1, schoolAndLessons: 3 },
  uyu: { school: 35, schoolAndLessons: 110 },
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
