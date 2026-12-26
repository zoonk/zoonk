import { type PricePlace } from "@zoonk/core/schools/billing/prices";
import { DEFAULT_LOCALE, type SupportedLocale } from "@zoonk/utils/locale";

/** The place a page opens on, from its language: never from who is reading. */
const FIRST_PLACE: Partial<Record<SupportedLocale, PricePlace>> = {
  [DEFAULT_LOCALE]: "us",
  es: "mx",
  pt: "br-private",
};

export function getFirstPlace(locale: SupportedLocale): PricePlace {
  return FIRST_PLACE[locale] ?? "other";
}
