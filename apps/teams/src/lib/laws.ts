import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { lawCards } from "@zoonk/core/requirements/requirements";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { REQUIRED_PATH } from "./site-paths";

export type LawPath = `${typeof REQUIRED_PATH}/${string}`;
type Words = LawCard["name"];

/** The places we have cards for, by the code a card names them with. */
const LAW_PLACES = ["US", "BR", "EU", "ES", "DE", "GB"] as const;
export type LawPlace = (typeof LAW_PLACES)[number];

const PLACE_CURRENCIES: Record<LawPlace, BillCurrency> = {
  BR: "brl",
  DE: "eur",
  ES: "eur",
  EU: "eur",
  GB: "gbp",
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

/** A law's page has one price, in the money of the place it's about. */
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

/** The places in order, the ones where the reader's language is spoken first. */
export function listLawsByPlace(locale: SupportedLocale): { laws: LawCard[]; place: LawPlace }[] {
  const places = LAW_PLACES.map((place) => ({
    laws: lawCards.filter((card) => getLawPlace(card) === place),
    place,
  }));

  const isTheirs = ({ laws }: { laws: LawCard[] }) =>
    locale !== DEFAULT_LOCALE && laws.every(({ languages }) => languages.includes(locale));

  return [
    ...places.filter((place) => isTheirs(place)),
    ...places.filter((place) => !isTheirs(place)),
  ];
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
