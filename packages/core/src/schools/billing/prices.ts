import { type SchoolPlanName } from "../plans/school-plan";

/** A month's price for one student, in whole units of the place's currency. */
type PlacePrices = {
  /** ISO code, which names the place in any language; none for everywhere else. */
  country: string | null;
  currency: string;
  school: number;
  schoolAndLessons: number;
};

export const PRICES = {
  br: { country: "BR", currency: "brl", school: 4, schoolAndLessons: 15 },
  ca: { country: "CA", currency: "cad", school: 1, schoolAndLessons: 3 },
  co: { country: "CO", currency: "cop", school: 1500, schoolAndLessons: 6000 },
  gb: { country: "GB", currency: "gbp", school: 1, schoolAndLessons: 2 },
  mx: { country: "MX", currency: "mxn", school: 10, schoolAndLessons: 40 },
  other: { country: null, currency: "usd", school: 1, schoolAndLessons: 3 },
  us: { country: "US", currency: "usd", school: 1, schoolAndLessons: 3 },
} as const satisfies Record<string, PlacePrices>;

export type PricePlace = keyof typeof PRICES;

/** In the order the menu lists them. */
export const PRICE_PLACES = [
  "us",
  "gb",
  "ca",
  "br",
  "mx",
  "co",
  "other",
] as const satisfies readonly PricePlace[];

/** A month for a school of this size: what each student costs, and the bill. */
export function getMonthPrice({
  place,
  plan,
  students,
}: {
  place: PricePlace;
  plan: SchoolPlanName;
  students: number;
}) {
  const student = PRICES[place][plan];
  return { bill: student * students, student };
}

/**
 * Which prices a country has, from its ISO code or a place inside it, such as `BR-SC`. Everywhere without a
 * price of its own pays the same in dollars.
 */
export function getPricePlace(place: string): PricePlace {
  const country = place.slice(0, "XX".length).toUpperCase();
  return PRICE_PLACES.find((known) => PRICES[known].country === country) ?? "other";
}
