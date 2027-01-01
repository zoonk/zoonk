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

type Often = Pick<Clock, "everyMonths" | "monthsAtFirst" | "often">;

export type FoundLaw = {
  card: LawCard;
  /** Where it holds: a whole place ("US") or some of it ("US-TX"). */
  codes: readonly string[];
  isInPerson: boolean;
  /** Null where its places differ, so no line tells one state another's number. */
  often: Often | null;
};

type Region = Place & { code: string };

/** The states, members or nations of a place. */
function listRegionsOf(place: FinderPlace): Region[] {
  const regions: Place[] =
    place === "EU"
      ? [...EUROPEAN_UNION].map((country) => ({ country }))
      : listRegions(place).map(({ code }) => ({ country: place, region: code }));

  return regions.map((region) => ({
    ...region,
    code: `${place}-${region.region ?? region.country}`,
  }));
}

export const FINDER_REGIONS: Readonly<Record<FinderPlace, readonly Region[]>> = {
  BR: listRegionsOf("BR"),
  EU: listRegionsOf("EU"),
  GB: listRegionsOf("GB"),
  US: listRegionsOf("US"),
};

function toOften(card: LawCard, places: readonly Place[]): Often | null {
  const all = places.map((place): Often => {
    const { everyMonths, monthsAtFirst, often } = getClock(card, { place });
    return { everyMonths, monthsAtFirst, often };
  });

  const [first] = all;
  const isOne = all.every((one) => JSON.stringify(one) === JSON.stringify(first));
  return first && isOne ? first : null;
}

function toFoundLaw(card: LawCard): FoundLaw {
  const place = FINDER_PLACE_OF[getLawPlace(card)];
  const regions = FINDER_REGIONS[place];
  const here = regions.filter((region) => holdsIn(card.places, region) === "yes");

  return {
    card,
    codes: here.length < regions.length ? here.map(({ code }) => code) : [place],
    isInPerson: here.every((region) => getWayTaught(card, { place: region }) === "inPerson"),
    often: toOften(card, here),
  };
}

function isWhole(code: string): boolean {
  return FINDER_PLACES.some((place) => place === code);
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

  return codes.some((code) => isWhole(code)) ? 1 : 2;
}

type FoundWork = { activity: Activity; codes: readonly string[] };

/** A kind of work, and where some law is about it. */
function toFoundWork(activity: Activity, laws: readonly FoundLaw[]): FoundWork {
  const codes = [
    ...new Set(
      laws.filter(({ card }) => card.work?.includes(activity)).flatMap((law) => law.codes),
    ),
  ];

  const whole = codes.filter((code) => isWhole(code));
  const isIn = (code: string) => whole.some((place) => code.startsWith(`${place}-`));
  return { activity, codes: codes.filter((code) => !isIn(code)) };
}

/** With the one that shows the rest, a row on a laptop and three on a phone. */
const FIRST_KINDS = 8;

/** The kinds of work a place opens on: what its whole country asks of first, which no state picked later takes away. */
function listFirstKinds(place: FinderPlace, work: readonly FoundWork[]): readonly Activity[] {
  return work
    .filter(({ codes }) => codes.some((code) => code.startsWith(place)))
    .toSorted(
      (one, other) => Number(other.codes.includes(place)) - Number(one.codes.includes(place)),
    )
    .slice(0, FIRST_KINDS)
    .map(({ activity }) => activity);
}

/** Every law we read, for a page that hides what isn't where somebody is or what their people do. */
export function findAllLaws() {
  const laws = lawCards
    .map((card) => toFoundLaw(card))
    .toSorted(
      (one, other) => rankLaw(one) - rankLaw(other) || rankCard(one.card) - rankCard(other.card),
    );

  const work = ACTIVITIES.map((activity) => toFoundWork(activity, laws));

  const firstIn = FINDER_PLACES.map((place) => ({ kinds: listFirstKinds(place, work), place }));

  return {
    advised: laws.filter((law) => isAdvised(law)),
    asked: laws.filter((law) => !isAdvised(law)),
    work: work.map((one) => ({
      ...one,
      /** Where it shows before anybody asks for more kinds. */
      firstIn: firstIn
        .filter(({ kinds }) => kinds.includes(one.activity))
        .map(({ place }) => place),
    })),
  };
}

export type AllLaws = ReturnType<typeof findAllLaws>;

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
  const member = MEMBER_OF_LOCALE[locale];

  return {
    member: member ? `EU-${member}` : "",
    place: PLACE_OF_CURRENCY[currency] ?? getPlaceOfReaders(locale),
  };
}
