import {
  type CompanyFact,
  type KindOfWork,
  type LawCard,
  type RequirementCondition,
  type RequirementPlace,
} from "./requirement-contract";

type Headcount = NonNullable<RequirementCondition["people"]>["at"];

/** A fact left out isn't known. */
export type RequirementFacts = Pick<RequirementCondition, "work"> & {
  company?: Partial<Record<CompanyFact, boolean>>;
  /** `atLeast`: how many we counted at a company that never said its size, which may have more. */
  people?: Partial<Record<Headcount | "atLeast", number>>;
  place: RequirementPlace;
  riskGrade?: number;
  /** Left out, the question is whether it reaches anybody in the company. */
  roles?: readonly NonNullable<RequirementCondition["roles"]>[number][];
};

export type MissingFact =
  | { fact: CompanyFact; kind: "company" }
  | { at: Headcount; kind: "people" }
  /** Its state, or its nation of the United Kingdom. */
  | { country: string; kind: "region" }
  | { kind: "riskGrade" }
  | { kind: "work" };

type Reach =
  | { missing: readonly MissingFact[]; reaches: "maybe" }
  | { reaches: "no" }
  | { reaches: "yes" };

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
    place.country === "EU"
      ? EUROPEAN_UNION.has(country) && !place.except?.includes(country)
      : place.country === country;

  return (
    sameCountry &&
    (!place.region || place.region === region) &&
    (!place.city || place.city === city)
  );
}

type Part = MissingFact | boolean;

/** A company that never said its state could be in any of them, so it's asked before a law is left out. */
export function decidePlace(places: readonly RequirementPlace[], known: RequirementPlace): Part {
  if (places.some((place) => covers(place, known))) {
    return true;
  }

  const isInSome =
    known.region === undefined &&
    places.some(({ region, ...place }) => region !== undefined && covers(place, known));

  return isInSome && { country: known.country, kind: "region" };
}

type Range = { max?: number; min?: number };

function isWithin({ max = Infinity, min = 0 }: Range, value: number) {
  return value >= min && value <= max;
}

/** A place never has more people than the company, so a small company answers for all of its places. */
function decideHeadcount(
  { at, max = Infinity, min = 0 }: Range & { at: Headcount },
  people: NonNullable<RequirementFacts["people"]>,
): Part {
  const known = people[at];

  if (known !== undefined) {
    return isWithin({ max, min }, known);
  }

  const counted = at === "company" ? (people.atLeast ?? 0) : 0;

  if (counted > max) {
    return false;
  }

  // However many more there are, it has started and never stops.
  if (counted >= min && max === Infinity) {
    return true;
  }

  const most = people.company ?? Infinity;

  if (most < min) {
    return false;
  }

  return min === 0 && most <= max ? true : { at, kind: "people" };
}

function doesOtherWork(work: readonly KindOfWork[], than: readonly KindOfWork[]): boolean {
  return work.length === 0 || work.some((kind) => !than.includes(kind));
}

function listParts(condition: RequirementCondition, facts: RequirementFacts): Part[] {
  const { company, otherWorkThan, people, places, riskGrade, roles, work } = condition;

  return [
    !places || decidePlace(places, facts.place),
    !roles || !facts.roles || roles.some((role) => facts.roles?.includes(role)),
    !work || (facts.work ? work.some((kind) => facts.work?.includes(kind)) : { kind: "work" }),
    !otherWorkThan || (facts.work ? doesOtherWork(facts.work, otherWorkThan) : { kind: "work" }),
    !company || (facts.company?.[company] ?? { fact: company, kind: "company" }),
    !people || decideHeadcount(people, facts.people ?? {}),
    !riskGrade ||
      (facts.riskGrade === undefined
        ? { kind: "riskGrade" }
        : isWithin(riskGrade, facts.riskGrade)),
  ];
}

function decideCondition(condition: RequirementCondition, facts: RequirementFacts): Reach {
  const parts = listParts(condition, facts);

  if (parts.includes(false)) {
    return { reaches: "no" };
  }

  const unknown = parts.filter((part) => typeof part !== "boolean");

  // Where it is only matters here to a company that does this work, so that's asked first.
  const missing = unknown.some(({ kind }) => kind === "work")
    ? unknown.filter(({ kind }) => kind !== "region")
    : unknown;

  return missing.length > 0 ? { missing, reaches: "maybe" } : { reaches: "yes" };
}

export function decideConditions(
  conditions: readonly RequirementCondition[],
  facts: RequirementFacts,
): Reach {
  const decided = conditions.map((condition) => decideCondition(condition, facts));

  if (decided.length === 0 || decided.some(({ reaches }) => reaches === "yes")) {
    return { reaches: "yes" };
  }

  const missing = decided.flatMap((reach) => (reach.reaches === "maybe" ? reach.missing : []));
  return missing.length > 0 ? { missing, reaches: "maybe" } : { reaches: "no" };
}

export function decideReach({ places, who }: LawCard, facts: RequirementFacts): Reach {
  const here = decidePlace(places, facts.place);

  if (typeof here === "boolean") {
    return here ? decideConditions(who.conditions, facts) : { reaches: "no" };
  }

  return { missing: [here], reaches: "maybe" };
}

/** What isn't known doesn't hold. */
export function holdsFor(condition: RequirementCondition, facts: RequirementFacts): boolean {
  return decideCondition(condition, facts).reaches === "yes";
}

/** One a company didn't say its state or its city for could be any of them. */
function mayCover({ city, region, ...place }: RequirementPlace, known: RequirementPlace): boolean {
  return covers(
    {
      ...place,
      ...(known.city !== undefined && { city }),
      ...(known.region !== undefined && { region }),
    },
    known,
  );
}

/** Nothing but what the company said rules a condition out. For what's worse to miss than to allow for. */
export function mayHoldFor(
  condition: RequirementCondition | undefined,
  facts: RequirementFacts,
): boolean {
  const { places, roles: _roles, ...rest } = condition ?? {};
  const isThere = !places || places.some((place) => mayCover(place, facts.place));
  return isThere && decideCondition(rest, facts).reaches !== "no";
}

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
