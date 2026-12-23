import { DEFAULT_LOCALE, type SupportedLocale } from "@zoonk/utils/locale";

/** A year's price for one student, in whole units of the place's currency. */
type PlacePrices = {
  currency: string;
  /** ISO code, which names the place in any language; none for everywhere else. */
  country: string | null;
  /** Kinds of school with a price of their own. */
  kind?: "private" | "public";
  lessons: number;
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
    lessons: 180,
    school: 48,
    smallestBill: 3600,
  },
  "br-public": {
    country: "BR",
    currency: "brl",
    kind: "public",
    lessons: 90,
    school: 36,
    sizeIncluded: true,
    smallestBill: 3600,
  },
  ca: { country: "CA", currency: "cad", lessons: 36, school: 9, smallestBill: 1600 },
  co: { country: "CO", currency: "cop", lessons: 72_000, school: 18_000, smallestBill: 1_800_000 },
  gb: { country: "GB", currency: "gbp", lessons: 24, school: 8, smallestBill: 1000 },
  mx: { country: "MX", currency: "mxn", lessons: 480, school: 120, smallestBill: 12_000 },
  other: { country: null, currency: "usd", lessons: 36, school: 8, smallestBill: 1200 },
  us: { country: "US", currency: "usd", lessons: 36, school: 8, smallestBill: 1200 },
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

export type PaidPlan = "lessons" | "school";

/** From this many students, “School and lessons” costs a third less. */
export const LARGE_SCHOOL = 2000;

const LARGE_SHARE = 2 / 3;

/** The place a page opens on, from its language: never from who is reading. */
const FIRST_PLACE: Partial<Record<SupportedLocale, PricePlace>> = {
  [DEFAULT_LOCALE]: "us",
  es: "mx",
  pt: "br-private",
};

export function getFirstPlace(locale: SupportedLocale): PricePlace {
  return FIRST_PLACE[locale] ?? "other";
}

/** A year for a school of this size: what each student costs, and the bill. */
export function getYearPrice({
  place,
  plan,
  students,
}: {
  place: PricePlace;
  plan: PaidPlan;
  students: number;
}) {
  const prices: PlacePrices = PRICES[place];
  const large = plan === "lessons" && students >= LARGE_SCHOOL && !prices.sizeIncluded;
  const student = large ? Math.round(prices[plan] * LARGE_SHARE) : prices[plan];
  const bill = Math.max(prices.smallestBill, student * students);

  return { bill, isSmallest: bill > student * students, large, student };
}
