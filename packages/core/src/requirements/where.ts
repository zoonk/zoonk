import { type LawCard, type LawCondition, type RequirementPlace } from "./requirement-contract";

/** Where a company is: a country and its state. A city is only ever named beside its law, since nobody asks for it. */
export type Place = Pick<RequirementPlace, "country" | "region">;

/** @internal */
export const EUROPEAN_UNION: ReadonlySet<string> = new Set([
  "AT",
  "BE",
  "BG",
  "CY",
  "CZ",
  "DE",
  "DK",
  "EE",
  "ES",
  "FI",
  "FR",
  "GR",
  "HR",
  "HU",
  "IE",
  "IT",
  "LT",
  "LU",
  "LV",
  "MT",
  "NL",
  "PL",
  "PT",
  "RO",
  "SE",
  "SI",
  "SK",
]);

function isInCountry({ country, except }: RequirementPlace, here: Place): boolean {
  return country === "EU"
    ? EUROPEAN_UNION.has(here.country) && !except?.includes(here.country)
    : country === here.country;
}

/** `maybe`: they're of some states of a country, and nobody said which one this is. */
export type Holds = "maybe" | "no" | "yes";

export function holdsIn(places: readonly RequirementPlace[], here: Place): Holds {
  const near = places.filter((place) => isInCountry(place, here));

  if (near.some(({ region }) => !region || region === here.region)) {
    return "yes";
  }

  return near.length > 0 && !here.region ? "maybe" : "no";
}

/** Whoever reads a law: where they are, which of its schedules is theirs, and, for one person, their groups. */
export type LawReader = {
  groups?: readonly string[];
  place: Place;
  /** Null: nobody said yet, or the law has one for everybody. */
  schedule?: string | null;
};

type Clause = { for?: LawCondition; when?: unknown };

function holdsAmong(asked: readonly string[] | undefined, own: readonly string[] | null): Holds {
  if (!asked) {
    return "yes";
  }

  if (own === null) {
    return "maybe";
  }

  return own.some((one) => asked.includes(one)) ? "yes" : "no";
}

/** A condition that's only words is nobody's to settle but the reader's, so it's never a yes. */
export function holdsFor(
  { for: condition = {}, when }: Clause,
  { groups, place, schedule }: LawReader,
): Holds {
  const parts = [
    condition.places ? holdsIn(condition.places, place) : "yes",
    holdsAmong(condition.groups, groups ?? null),
    holdsAmong(condition.schedules, schedule ? [schedule] : null),
    when ? "maybe" : "yes",
  ] as const;

  return parts.find((part) => part === "no") ?? parts.find((part) => part === "maybe") ?? "yes";
}

/** Everywhere it's from when it isn't a law of this place, so a card of another state says all it has. */
export function readAs({ places }: Pick<LawCard, "places">, reader: LawReader): LawReader {
  const [first] = places;
  return holdsIn(places, reader.place) === "no" && first ? { ...reader, place: first } : reader;
}
