import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { lawCards, listLawTexts } from "@zoonk/core/requirements/requirements";
import { holdsIn } from "@zoonk/core/requirements/where";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { readWords } from "./read-words";
import { REQUIRED_PATH } from "./site-paths";

export type LawPath = `${typeof REQUIRED_PATH}/${string}`;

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

/**
 * The one that holds everywhere the card is for, or in most of a country, as Great Britain's does. None where each of
 * its places has a law of its own.
 */
export function findCommonText(card: LawCard): LawCard["texts"][number] | null {
  const isEverywhere = ({ place }: LawCard["texts"][number]) =>
    !place || Array.isArray(place) || card.places.every((own) => holdsIn([place], own) === "yes");

  return listLawTexts(card).find((text) => isEverywhere(text)) ?? null;
}

/** In Brazil a training goes by its rule, such as "NR-1: Segurança no primeiro dia". Beside the rule, it's said once. */
export function readLawTitle(
  card: LawCard,
  locale: SupportedLocale,
): {
  /** Empty where each place has a law of its own. */
  law: string;
  name: string;
} {
  const law = findCommonText(card)?.name ?? "";
  const [rule = ""] = law.split(",");
  const name = readWords(card.name, locale);
  return { law, name: rule && name.startsWith(`${rule}: `) ? name.slice(rule.length + 2) : name };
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

export function isForStates({ places }: LawCard): boolean {
  return places.every(({ region }) => region !== undefined);
}

export function isForOtherStates(card: LawCard): boolean {
  return isForStates(card) && card.places.length > FEW_STATES;
}

/** Those of the same country on the same thing, this one among them. */
export function listLawsBeside(card: LawCard): LawCard[] {
  return lawCards.filter(
    (one) => one.subject === card.subject && getLawPlace(one) === getLawPlace(card),
  );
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
