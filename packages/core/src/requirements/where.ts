import {
  type Activity,
  type CompanyFact,
  type Count,
  type RequirementPlace,
} from "./requirement-contract";

/** Of its people or its workplaces, how many something is true of. */
export type Extent = "all" | "none" | "some";

/** `cities`: what it said of those with a law of their own, beside the one it typed. */
export type KnownPlace = RequirementPlace & { cities?: Readonly<Record<string, Extent>> };

export type MissingFact =
  | { activity: Activity; kind: "does" }
  | { fact: CompanyFact; kind: "is" }
  | { kind: "count"; of: Count }
  /** Whether it works in this city, whose law asks for more than its state's. */
  | { city: string; kind: "city" }
  /** Its state, or its nation of the United Kingdom. */
  | { country: string; kind: "region" }
  | { kind: "riskGrade" };

const EUROPEAN_UNION: ReadonlySet<string> = new Set([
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

/**
 * `any`: a law that names somebody is about a company with one of them. `all`: only what's true of the whole
 * company leaves it out of one, so a hospital's own rule never takes the general one off the shop beside it.
 */
export type Quantifier = "all" | "any";

/** Undefined while nobody said. One that typed its city may have people elsewhere, so `all` is asked. */
function readCity(city: string, known: KnownPlace, how: Quantifier): boolean | undefined {
  const said = known.cities?.[city];

  if (said) {
    return how === "all" ? said === "all" : said !== "none";
  }

  if (known.city === city) {
    return how === "any" || undefined;
  }

  const isElsewhere = known.city === "" || Object.values(known.cities ?? {}).includes("all");
  return isElsewhere ? false : undefined;
}

function coversRegion({ country, except, region }: RequirementPlace, known: KnownPlace): boolean {
  const sameCountry =
    country === "EU"
      ? EUROPEAN_UNION.has(known.country) && !except?.includes(known.country)
      : country === known.country;

  return sameCountry && (!region || region === known.region);
}

/** Holds, doesn't, or turns on these. */
export type Part = boolean | readonly MissingFact[];

/** A company that never said its state could be in any of them, so it's asked before a law is left out. */
export function decidePlace(
  places: readonly RequirementPlace[],
  known: KnownPlace,
  how: Quantifier = "any",
): Part {
  const near = places.filter((place) => coversRegion(place, known));
  const cityOf = ({ city }: RequirementPlace) => !city || readCity(city, known, how);

  if (near.some((place) => cityOf(place) === true)) {
    return true;
  }

  if (known.region === undefined) {
    const isInSome = places.some(
      ({ region, ...place }) => region !== undefined && coversRegion(place, known),
    );

    return isInSome && [{ country: known.country, kind: "region" }];
  }

  const cities = near
    .filter((place) => cityOf(place) === undefined)
    .flatMap(({ city }) => (city ? [{ city, kind: "city" as const }] : []));

  return cities.length > 0 && cities;
}

/** One a company didn't say its state or its city for could be any of them. */
export function mayCover({ city, region, ...place }: RequirementPlace, known: KnownPlace): boolean {
  const isNear = coversRegion({ ...place, ...(known.region !== undefined && { region }) }, known);
  return isNear && (!city || readCity(city, known, "any") !== false);
}

/** Whoever typed its city is there, for what only asks where most of its people are. */
export function withTypedCity(place: KnownPlace): KnownPlace {
  const { cities, city } = place;
  return { ...place, cities: { ...(city && { [city]: "all" }), ...cities } };
}
