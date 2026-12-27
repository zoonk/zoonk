import {
  PRICES,
  PRICE_PLACES,
  type PricePlace,
  getPricePlace,
} from "@zoonk/core/schools/billing/prices";
import { getRequestCountry } from "@zoonk/utils/locale-request";

/** Whose prices a page shows at its own address. Everywhere without a price of its own pays the same. */
export const DEFAULT_PRICE_PLACE = "other" satisfies PricePlace;

function isDefault(place: PricePlace): boolean {
  const { currency, school, schoolAndLessons } = PRICES[DEFAULT_PRICE_PLACE];
  const own = PRICES[place];

  return (
    own.currency === currency && own.school === school && own.schoolAndLessons === schoolAndLessons
  );
}

/** The places whose prices are pages of their own, which the proxy serves at the same address. */
export const PRICED_PLACES = PRICE_PLACES.filter((place) => !isDefault(place));

/** From where the visitor is, as on zoonk.com. */
export function getVisitorPlace(headers: Pick<Headers, "get">): PricePlace {
  const place = getPricePlace(getRequestCountry(headers));
  return isDefault(place) ? DEFAULT_PRICE_PLACE : place;
}

export function findPricedPlace(name: string): PricePlace | null {
  return PRICED_PLACES.find((place) => place === name) ?? null;
}
