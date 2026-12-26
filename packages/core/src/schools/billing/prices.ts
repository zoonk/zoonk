import { type SchoolPlanName } from "../plans/school-plan";

/** A year's price for one student, in whole units of the place's currency. */
type PlacePrices = {
  currency: string;
  /** ISO code, which names the place in any language; none for everywhere else. */
  country: string | null;
  /** Kinds of school with a price of their own. */
  kind?: "private" | "public";
  schoolAndLessons: number;
  school: number;
  /** A year's bill never goes under it. */
  smallestBill: number;
  /** Already at the price of a large network, so size takes nothing off. */
  sizeIncluded?: boolean;
};

export const PRICES = {
  "br-private": {
    country: "BR",
    currency: "brl",
    kind: "private",
    school: 48,
    schoolAndLessons: 180,
    smallestBill: 3600,
  },
  "br-public": {
    country: "BR",
    currency: "brl",
    kind: "public",
    school: 36,
    schoolAndLessons: 90,
    sizeIncluded: true,
    smallestBill: 3600,
  },
  ca: { country: "CA", currency: "cad", school: 9, schoolAndLessons: 36, smallestBill: 1600 },
  co: {
    country: "CO",
    currency: "cop",
    school: 18_000,
    schoolAndLessons: 72_000,
    smallestBill: 1_800_000,
  },
  gb: { country: "GB", currency: "gbp", school: 8, schoolAndLessons: 24, smallestBill: 1000 },
  mx: { country: "MX", currency: "mxn", school: 120, schoolAndLessons: 480, smallestBill: 12_000 },
  other: { country: null, currency: "usd", school: 8, schoolAndLessons: 36, smallestBill: 1200 },
  us: { country: "US", currency: "usd", school: 8, schoolAndLessons: 36, smallestBill: 1200 },
} as const satisfies Record<string, PlacePrices>;

export type PricePlace = keyof typeof PRICES;

/** In the order the menu lists them. */
export const PRICE_PLACES = [
  "us",
  "gb",
  "ca",
  "br-private",
  "br-public",
  "mx",
  "co",
  "other",
] as const satisfies readonly PricePlace[];

/** From this many students, “School and lessons” costs a third less. */
export const LARGE_SCHOOL = 2000;

const LARGE_SHARE = 2 / 3;

/** A year for a school of this size: what each student costs, and the bill. */
export function getYearPrice({
  place,
  plan,
  students,
}: {
  place: PricePlace;
  plan: SchoolPlanName;
  students: number;
}) {
  const prices: PlacePrices = PRICES[place];
  const large = plan === "schoolAndLessons" && students >= LARGE_SCHOOL && !prices.sizeIncluded;
  const student = large ? Math.round(prices[plan] * LARGE_SHARE) : prices[plan];
  const bill = Math.max(prices.smallestBill, student * students);

  return { bill, isSmallest: bill > student * students, large, student };
}

/** Where a school pays, from its own place. Everywhere without a price of its own pays the same in dollars. */
export function getPricePlace({
  isPublic,
  place,
}: {
  isPublic: boolean | null;
  place: string;
}): PricePlace {
  const country = place.slice(0, "XX".length);

  if (country === "BR") {
    return isPublic ? "br-public" : "br-private";
  }

  return PRICE_PLACES.find((known) => PRICES[known].country === country) ?? "other";
}
