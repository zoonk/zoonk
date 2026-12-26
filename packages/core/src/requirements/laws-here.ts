import { readCardIn } from "./card-in";
import {
  ACTIVITIES,
  type Activity,
  type LawCard,
  type RequirementPlace,
} from "./requirement-contract";
import { lawCards } from "./requirements";
import { type Place, holdsFor, holdsIn } from "./where";

type Subject = LawCard["subject"];

/** Where a place has no law on the first one, these hold what it does say about it. */
const NEAR_SUBJECTS: Partial<Record<Subject, readonly Subject[]>> = {
  fire: ["firstAid"],
  forklifts: ["machines"],
  harassment: ["sexualViolence", "equalTreatment"],
  heights: ["machines"],
  jobSafety: ["safetyBasics"],
  sexualViolence: ["harassment"],
};

/** The subject first, then what else may stand for it where a place has no law on it. */
export function listNearSubjects(subject: Subject): Subject[] {
  return [subject, ...(NEAR_SUBJECTS[subject] ?? [])];
}

/** A state's own laws, so a list of a country's can't be shown before somebody says which state. */
export function asksRegion({ country, region }: Place): boolean {
  return (
    !region &&
    lawCards.some(({ places }) =>
      places.some((place) => place.country === country && place.region !== undefined),
    )
  );
}

export function isLawIn(card: LawCard, place: Place): boolean {
  return holdsIn(card.places, place) !== "no";
}

/** Without a city's own, which stands beside its state's law on the same thing. */
function listStatePlaces({ places }: LawCard): RequirementPlace[] {
  return places.filter(({ city }) => !city);
}

export type LawHere =
  | { card: LawCard; kind: "here" }
  | { country: string; kind: "askRegion" }
  | { kind: "none" };

/**
 * A subject's course is another one in each place, so one picked before a company's place was known is picked
 * again with this. `none`: we have no card on it for that place, so nothing of ours stands in for its law.
 */
export function findLawHere({ subject }: LawCard, place: Place): LawHere {
  const found = listNearSubjects(subject).map((one): LawHere => {
    const cards = lawCards.filter((card) => card.subject === one);
    const card = cards.find((some) => holdsIn(listStatePlaces(some), place) === "yes");

    if (card) {
      return { card, kind: "here" };
    }

    return cards.some((some) => holdsIn(some.places, place) === "maybe")
      ? { country: place.country, kind: "askRegion" }
      : { kind: "none" };
  });

  return found.find(({ kind }) => kind !== "none") ?? { kind: "none" };
}

/** Whom a law is for, with its number where it has one, in one line. */
export function readWhoLine(card: LawCard, place: Place): LawCard["name"] {
  const { groups, who } = readCardIn(card, place);
  const said = who.line?.find((line) => holdsFor(line, { place }) === "yes");
  const group = groups.find(({ places }) => !places || holdsIn(places, place) !== "no");
  return said?.words ?? group?.who ?? who.words;
}

function findInPlace({ inPlace = [] }: LawCard, place: Place) {
  return inPlace.find((own) => holdsIn([own.place], place) === "yes");
}

/** What it's called there. `city` is the one whose part of the law a list shows. */
export function readLawName(card: LawCard, place: Place, city?: string): LawCard["name"] {
  const inCity = card.who.cities?.find((own) => own.place.city === city);
  return inCity?.name ?? findInPlace(card, place)?.name ?? card.name;
}

/** Whom it's for there, whole. */
export function readWhom(card: LawCard, place: Place): LawCard["name"] {
  return findInPlace(card, place)?.who ?? readCardIn(card, place).who.words;
}

/** Whether a law orders it here. The rest is good advice, or a law only orders it of a few, as its line says. */
function isOrdered({ basis, orderedFor = [] }: LawCard, place: Place): boolean {
  return (
    basis === "law" ||
    basis === "maybe" ||
    orderedFor.some((clause) => clause.for && holdsFor(clause, { place }) === "yes")
  );
}

function listCities({ places, who }: LawCard, place: Place): string[] {
  const own = places.flatMap(({ city, ...state }) =>
    city && holdsIn([state], place) === "yes" ? [city] : [],
  );

  return [
    ...own,
    ...(who.cities ?? []).flatMap(({ place: { city, ...state } }) =>
      holdsIn([state], place) === "yes" ? [city] : [],
    ),
  ];
}

type CityPlace = Place & { city: string };

/** What a part of the list has in common, which is all its heading says: never that a law is the company's. */
type LawSectionAbout =
  | { activity: Activity; isPicked: boolean; kind: "work" }
  | { kind: "city"; place: CityPlace }
  | { kind: "everybody" }
  | { kind: "noLaw" };

export type LawSection = { about: LawSectionAbout; cards: LawCard[] };

/** Those for everybody before those that start at a number, then those ordered of a few, and last what we couldn't read. */
function rankCard({ basis, who }: LawCard): number {
  if (basis === "law") {
    return Number(who.line !== undefined);
  }

  return basis === "maybe" ? 3 : 2;
}

function listByWork(
  cards: readonly LawCard[],
  { among, isPicked }: { among: readonly Activity[]; isPicked: boolean },
): LawSection[] {
  const groups = Map.groupBy(cards, ({ work = [] }) => among.find((one) => work.includes(one)));

  return among.map((activity) => ({
    about: { activity, isPicked, kind: "work" as const },
    cards: groups.get(activity) ?? [],
  }));
}

/**
 * Every law of a place, each once, and a city's part of one beside it under the city's name. What a company ticked
 * only decides the order, so nothing disappears by it.
 */
export function listLawsHere(place: Place, picked: readonly Activity[]): LawSection[] {
  const here = lawCards
    .filter((card) => holdsIn(card.places, place) === "yes")
    .toSorted((one, other) => rankCard(one) - rankCard(other));

  const [ordered = [], advised = []] = [true, false].map((is) =>
    here.filter((card) => isOrdered(card, place) === is),
  );

  const ofState = ordered.filter((card) => holdsIn(listStatePlaces(card), place) === "yes");
  const mine = ACTIVITIES.filter((activity) => picked.includes(activity));
  const isMine = ({ work = [] }: LawCard) => work.some((activity) => mine.includes(activity));
  const byWork = ofState.filter(({ work }) => work);
  const cities = [...new Set(ordered.flatMap((card) => listCities(card, place)))];

  const sections: LawSection[] = [
    { about: { kind: "everybody" }, cards: ofState.filter(({ work }) => !work) },
    ...listByWork(
      byWork.filter((card) => isMine(card)),
      { among: mine, isPicked: true },
    ),
    ...cities.map((city) => ({
      about: { kind: "city" as const, place: { ...place, city } },
      cards: ordered.filter((card) => listCities(card, place).includes(city)),
    })),
    ...listByWork(
      byWork.filter((card) => !isMine(card)),
      { among: ACTIVITIES, isPicked: false },
    ),
    { about: { kind: "noLaw" }, cards: advised },
  ];

  return sections.filter(({ cards }) => cards.length > 0);
}

/** The kinds of work some law of a place is about, where they work before what they do. */
export function listWorkHere(place: Place): Activity[] {
  const known = new Set(
    lawCards.filter((card) => isLawIn(card, place)).flatMap(({ work = [] }) => work),
  );

  return ACTIVITIES.filter((activity) => known.has(activity));
}
