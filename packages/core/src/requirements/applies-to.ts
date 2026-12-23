import {
  type Requirement,
  type RequirementCondition,
  type RequirementPlace,
} from "./requirement-contract";

/** A fact left out isn't known, and a condition on it doesn't hold. */
export type RequirementFacts = Pick<RequirementCondition, "work"> & {
  company?: readonly NonNullable<RequirementCondition["company"]>[];
  people?: Partial<Record<NonNullable<RequirementCondition["people"]>["at"], number>>;
  place: RequirementPlace;
  riskGrade?: number;
  /** Left out, the question is whether it reaches anybody in the company. */
  roles?: readonly NonNullable<RequirementCondition["roles"]>[number][];
};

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

function covers(place: RequirementPlace, { city, country, region }: RequirementPlace): boolean {
  const sameCountry =
    place.country === "EU" ? EUROPEAN_UNION.has(country) : place.country === country;

  return (
    sameCountry &&
    (!place.region || place.region === region) &&
    (!place.city || place.city === city)
  );
}

function isWithin(
  { max = Infinity, min = 0 }: { max?: number; min?: number },
  value: number | undefined,
): boolean {
  return value !== undefined && value >= min && value <= max;
}

function holdsFor(condition: RequirementCondition, facts: RequirementFacts): boolean {
  const { company, people, places, riskGrade, roles, work } = condition;

  return [
    !company || facts.company?.includes(company),
    !people || isWithin(people, facts.people?.[people.at]),
    !places || places.some((place) => covers(place, facts.place)),
    !riskGrade || isWithin(riskGrade, facts.riskGrade),
    !roles || !facts.roles || roles.some((role) => facts.roles?.includes(role)),
    !work || work.some((kind) => facts.work?.includes(kind)),
  ].every(Boolean);
}

export function appliesTo({ places, who }: Requirement, facts: RequirementFacts): boolean {
  return (
    places.some((place) => covers(place, facts.place)) &&
    (who.conditions.length === 0 || who.conditions.some((condition) => holdsFor(condition, facts)))
  );
}

/** The clause of a list of dates or minutes that rules these people. */
export function pickClause<Clause extends { for?: RequirementCondition }>(
  clauses: readonly Clause[],
  facts: RequirementFacts,
): Clause | null {
  return (
    clauses.find((clause) => clause.for && holdsFor(clause.for, facts)) ??
    clauses.find((clause) => !clause.for) ??
    null
  );
}
