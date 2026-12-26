import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { lawCards } from "@zoonk/core/requirements/requirements";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { REQUIRED_PATH } from "./site-paths";

export type LawPath = `${typeof REQUIRED_PATH}/${string}`;
type Words = LawCard["name"];

const LAW_PLACES = ["US", "BR", "EU", "ES", "DE", "FR", "PT", "GB"] as const;
export type LawPlace = (typeof LAW_PLACES)[number];

const PLACE_CURRENCIES: Record<LawPlace, BillCurrency> = {
  BR: "brl",
  DE: "eur",
  ES: "eur",
  EU: "eur",
  FR: "eur",
  GB: "gbp",
  PT: "eur",
  US: "usd",
};

export function getLawPath({ id }: LawCard): LawPath {
  return `${REQUIRED_PATH}/${id}`;
}

export function getLawPlace({ id, places }: LawCard): LawPlace {
  const place = LAW_PLACES.find((code) => code === places[0]?.country);

  if (!place) {
    throw new Error(`The site has no words for where ${id} applies: add its place to LAW_PLACES.`);
  }

  return place;
}

export function getLawCurrency(card: LawCard): BillCurrency {
  return PLACE_CURRENCIES[getLawPlace(card)];
}

/** A card says everything in English and in its place's languages, and its page exists only in those. */
export function getLawLocales({ languages }: LawCard): SupportedLocale[] {
  return SUPPORTED_LOCALES.filter(
    (locale) => locale === DEFAULT_LOCALE || languages.includes(locale),
  );
}

export function readWords(words: Words, locale: SupportedLocale): string {
  return words[locale] ?? words.en;
}

/** Where most readers of a language are, so their own laws open the list. */
const READERS_PLACES: Partial<Record<SupportedLocale, readonly LawPlace[]>> = {
  de: ["EU", "DE"],
  es: ["EU", "ES"],
  fr: ["EU", "FR"],
  it: ["EU"],
  pl: ["EU"],
  pt: ["BR"],
};

export function listLawsByPlace(locale: SupportedLocale): { laws: LawCard[]; place: LawPlace }[] {
  const places = new Set([...(READERS_PLACES[locale] ?? []), ...LAW_PLACES]);

  return [...places].map((place) => ({
    laws: lawCards.filter((card) => getLawPlace(card) === place),
    place,
  }));
}

/** Up to so many, a card's own name says its states. */
const NAMED_STATES = 3;
/** More of a country's states than this, and the card is for the ones we read no law of their own for. */
const FEW_STATES = 6;

function isForStates({ places }: LawCard): boolean {
  return places.every(({ region }) => region !== undefined);
}

export function isForOtherStates(card: LawCard): boolean {
  return isForStates(card) && card.places.length > FEW_STATES;
}

/** The states a list has to say, since the card's name doesn't. */
export function listUnnamedStates(card: LawCard): LawCard["places"] {
  return isForStates(card) && card.places.length > NAMED_STATES && !isForOtherStates(card)
    ? card.places
    : [];
}

/**
 * Sends every language a law's page doesn't have to its page in English.
 * @lintignore `next.config.ts` reads it.
 */
export function getLawRedirects() {
  return lawCards.flatMap((card) => {
    const missing = SUPPORTED_LOCALES.filter((locale) => !getLawLocales(card).includes(locale));
    const path = getLawPath(card);

    return missing.length === 0
      ? []
      : ["", ".md"].map((ending) => ({
          destination: `/${DEFAULT_LOCALE}${path}${ending}`,
          permanent: false,
          source: `/:lang(${missing.join("|")})${path}${ending}`,
        }));
  });
}
