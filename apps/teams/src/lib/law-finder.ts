import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { type Clock, getClock } from "@zoonk/core/requirements/clocks";
import { getWayTaught } from "@zoonk/core/requirements/course-hours";
import { rankCard } from "@zoonk/core/requirements/laws-here";
import {
  ACTIVITIES,
  type Activity,
  type LawCard,
} from "@zoonk/core/requirements/requirement-contract";
import { lawCards } from "@zoonk/core/requirements/requirements";
import { EUROPEAN_UNION, type Place, holdsIn } from "@zoonk/core/requirements/where";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type LawPlace, getLawPlace } from "./laws";
import { listRegions } from "./regions";

/** What a visitor picks first. A member's own laws stand under its union. */
export const FINDER_PLACES = ["US", "BR", "EU", "GB"] as const satisfies readonly LawPlace[];

export type FinderPlace = (typeof FINDER_PLACES)[number];

const FINDER_PLACE_OF: Record<LawPlace, FinderPlace> = {
  BR: "BR",
  DE: "EU",
  ES: "EU",
  EU: "EU",
  FR: "EU",
  GB: "GB",
  PT: "EU",
  US: "US",
};

export type Often = Pick<Clock, "everyMonths" | "monthsAtFirst" | "often">;

export type FoundLaw = {
  card: LawCard;
  /** Left out where it's the same in the whole place. */
  codes?: readonly string[];
  isInPerson: boolean;
  /** Null where its places differ, so no line tells one state another's number. */
  often: Often | null;
};

/** Short, and only ever read beside the place it's in. */
export function toPlaceCode({ country, region }: Place): string {
  return region ?? country;
}

/** The states, members or nations of a place. */
export function listFinderRegions(place: FinderPlace): Place[] {
  return place === "EU"
    ? [...EUROPEAN_UNION].map((country) => ({ country }))
    : listRegions(place).map(({ code }) => ({ country: place, region: code }));
}

function toOften(card: LawCard, places: readonly Place[]): Often | null {
  const all = places.map((place): Often => {
    const { everyMonths, monthsAtFirst, often } = getClock(card, { place });
    return { everyMonths, monthsAtFirst, often };
  });

  const [first] = all;
  const isOne = all.every((one) => JSON.stringify(one) === JSON.stringify(first));
  return first && isOne ? first : null;
}

function toFoundLaw(card: LawCard, regions: readonly Place[]): FoundLaw {
  const here = regions.filter((place) => holdsIn(card.places, place) === "yes");

  return {
    card,
    codes: here.length < regions.length ? here.map((place) => toPlaceCode(place)) : undefined,
    isInPerson: here.every((place) => getWayTaught(card, { place }) === "inPerson"),
    often: toOften(card, here),
  };
}

/** Good advice, or what a law only orders of a few. */
function isAdvised({ card: { basis } }: FoundLaw): boolean {
  return basis === "defense" || basis === "goodPractice";
}

/** Those about a kind of work first, since they show only once somebody picks it. Then the whole country's, then a state's. */
function rankLaw({ card, codes }: FoundLaw): number {
  if (card.work) {
    return 0;
  }

  return codes ? 2 : 1;
}

export type FoundWork = { activity: Activity; codes?: readonly string[] };

/** Where some law is about it. Left out of `codes` where that's everywhere. */
function toFoundWork(activity: Activity, laws: readonly FoundLaw[]): FoundWork[] {
  const about = laws.filter(({ card }) => card.work?.includes(activity));

  if (about.length === 0) {
    return [];
  }

  return about.some(({ codes }) => !codes)
    ? [{ activity }]
    : [{ activity, codes: [...new Set(about.flatMap(({ codes = [] }) => codes))] }];
}

export function findLawsIn(place: FinderPlace) {
  const regions = listFinderRegions(place);

  const laws = lawCards
    .filter((card) => FINDER_PLACE_OF[getLawPlace(card)] === place)
    .map((card) => toFoundLaw(card, regions))
    .toSorted(
      (one, other) => rankLaw(one) - rankLaw(other) || rankCard(one.card) - rankCard(other.card),
    );

  return {
    advised: laws.filter((law) => isAdvised(law)),
    asked: laws.filter((law) => !isAdvised(law)),
    regions,
    work: ACTIVITIES.flatMap((activity) => toFoundWork(activity, laws)),
  };
}

export type LawsIn = ReturnType<typeof findLawsIn>;

/** The page is built once for each currency, and each belongs to a place whose laws we read. */
const PLACE_OF_CURRENCY: Partial<Record<BillCurrency, FinderPlace>> = {
  brl: "BR",
  eur: "EU",
  gbp: "GB",
};

const MEMBER_OF_LOCALE: Partial<Record<SupportedLocale, string>> = {
  de: "DE",
  es: "ES",
  fr: "FR",
  it: "IT",
  pl: "PL",
  pt: "PT",
};

/** In dollars somebody may be anywhere, so there the language says where most of its readers are. */
function getPlaceOfReaders(locale: SupportedLocale): FinderPlace {
  if (locale === "pt") {
    return "BR";
  }

  return MEMBER_OF_LOCALE[locale] ? "EU" : "US";
}

/** What shows before anybody picks, with the member of the union most readers of the language are in. */
export function getFirstPlace({
  currency,
  locale,
}: {
  currency: BillCurrency;
  locale: SupportedLocale;
}): { member: string; place: FinderPlace } {
  return {
    member: MEMBER_OF_LOCALE[locale] ?? "",
    place: PLACE_OF_CURRENCY[currency] ?? getPlaceOfReaders(locale),
  };
}
