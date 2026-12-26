import { getLawQuestionKey } from "./law-question-key";
import {
  ACTIVITIES,
  type Activity,
  COMPANY_FACTS,
  COUNTS,
  type CompanyFact,
  type Count,
  type LawCard,
  type LawGroup,
  type RequirementCondition,
  type RequirementPlace,
} from "./requirement-contract";

/** `notIn`: cities it said it isn't in, for one that never typed its own. */
export type KnownPlace = RequirementPlace & { notIn?: readonly string[] };

/** A fact left out isn't known, and neither is an activity: only `false` says nobody does it. */
export type RequirementFacts = {
  /** `atLeast`: how many we counted at a company that never said its size, which may have more. */
  counts?: Partial<Record<Count | "atLeast", number>>;
  does?: Partial<Record<Activity, boolean>>;
  /** Of one card's groups. Left out, the question is whether it reaches anybody in the company. */
  groups?: readonly string[];
  is?: Partial<Record<CompanyFact, boolean>>;
  place: KnownPlace;
  riskGrade?: number;
};

export type MissingFact =
  | { activity: Activity; kind: "does" }
  | { fact: CompanyFact; kind: "is" }
  | { kind: "count"; of: Count }
  /** Whether it works in this city, whose law asks for more than its state's. */
  | { city: string; kind: "city" }
  /** Its state, or its nation of the United Kingdom. */
  | { country: string; kind: "region" }
  | { kind: "riskGrade" };

/** What a number of the company's own says of the number a law asks for. */
const COUNT_BOUNDS: Record<Count, "apart" | "beyond" | "within"> = {
  company: "within",
  countedInSpain: "beyond",
  hotelRooms: "apart",
  inState: "within",
  inWorkplace: "within",
  inWorkplaceAtOnce: "within",
  peopleWithContractors: "beyond",
  peopleWithVisitors: "apart",
  screensInPlace: "apart",
  shopStaffInState: "within",
  warehouseStaffInPlace: "apart",
  warehouseStaffInState: "apart",
};

export type Reach =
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

/** Holds, doesn't, or turns on these. */
type Part = boolean | readonly MissingFact[];

/** Where it may be, while it never said its city, and didn't say it isn't in this one. */
function isCityOpen(city: string | undefined, known: KnownPlace): boolean {
  return city !== undefined && known.city === undefined && !known.notIn?.includes(city);
}

/** A company that never said its state could be in any of them, so it's asked before a law is left out. */
export function decidePlace(places: readonly RequirementPlace[], known: KnownPlace): Part {
  if (places.some((place) => covers(place, known))) {
    return true;
  }

  if (known.region === undefined) {
    const isInSome = places.some(
      ({ region, ...place }) => region !== undefined && covers(place, known),
    );

    return isInSome && [{ country: known.country, kind: "region" }];
  }

  const cities = places
    .filter(({ city, ...place }) => isCityOpen(city, known) && covers(place, known))
    .flatMap(({ city }) => (city ? [{ city, kind: "city" as const }] : []));

  return cities.length > 0 && cities;
}

type Range = { max?: number; min?: number };

function isWithin({ max = Infinity, min = 0 }: Range, value: number) {
  return value >= min && value <= max;
}

/** Nobody's asked how many work in their state who said how many work in its shops, when that's enough. */
const PART_OF: Partial<Record<Count, Count>> = {
  inWorkplaceAtOnce: "inWorkplace",
  shopStaffInState: "inState",
};

function countParts(of: Count, counts: NonNullable<RequirementFacts["counts"]>): number {
  const parts = COUNTS.filter((count) => PART_OF[count] === of);
  return Math.max(0, ...parts.map((count) => counts[count] ?? 0));
}

/** The fewest and the most there can be, from what the company said of itself. */
function boundCount(of: Count, counts: NonNullable<RequirementFacts["counts"]>) {
  const { atLeast = 0, company } = counts;
  const whole = PART_OF[of];
  const bound = of === "company" ? "same" : COUNT_BOUNDS[of];

  return {
    least: bound === "same" || bound === "beyond" ? (company ?? atLeast) : countParts(of, counts),
    most: Math.min(
      bound === "same" || bound === "within" ? (company ?? Infinity) : Infinity,
      (whole && counts[whole]) ?? Infinity,
    ),
  };
}

function decideCount(
  { of, ...range }: NonNullable<RequirementCondition["count"]>,
  counts: NonNullable<RequirementFacts["counts"]>,
): Part {
  const known = counts[of];

  const { least, most } =
    known === undefined ? boundCount(of, counts) : { least: known, most: known };

  if (isWithin(range, least) && isWithin(range, most)) {
    return true;
  }

  const { max = Infinity, min = 0 } = range;
  return least <= max && most >= min && [{ kind: "count", of }];
}

function decideActivities(
  asked: readonly Activity[],
  does: NonNullable<RequirementFacts["does"]>,
): Part {
  const unknown = asked.filter((activity) => does[activity] === undefined);

  return (
    asked.some((activity) => does[activity]) ||
    (unknown.length > 0 && unknown.map((activity) => ({ activity, kind: "does" as const })))
  );
}

/** Whoever said where people work and named nothing else does only that. */
function decideOtherActivities(
  than: readonly Activity[],
  does: NonNullable<RequirementFacts["does"]>,
): Part {
  const doesAnother = ACTIVITIES.some((activity) => does[activity] && !than.includes(activity));
  const onlyThose = decideActivities(than, does);

  if (doesAnother || onlyThose === false) {
    return true;
  }

  return onlyThose === true ? false : onlyThose;
}

/** Each has to be as the condition says. */
function decideFacts(
  asked: NonNullable<RequirementCondition["is"]>,
  known: NonNullable<RequirementFacts["is"]>,
): Part {
  const facts = COMPANY_FACTS.filter((fact) => asked[fact] !== undefined);

  if (facts.some((fact) => known[fact] !== undefined && known[fact] !== asked[fact])) {
    return false;
  }

  const unknown = facts.filter((fact) => known[fact] === undefined);
  return unknown.length === 0 || unknown.map((fact) => ({ fact, kind: "is" as const }));
}

function listParts(condition: RequirementCondition, facts: RequirementFacts): Part[] {
  const { count, does, doesMoreThan, groups, is, places, riskGrade } = condition;

  return [
    !places || decidePlace(places, facts.place),
    !groups || !facts.groups || groups.some((group) => facts.groups?.includes(group)),
    !does || decideActivities(does, facts.does ?? {}),
    !doesMoreThan || decideOtherActivities(doesMoreThan, facts.does ?? {}),
    !is || decideFacts(is, facts.is ?? {}),
    !count || decideCount(count, facts.counts ?? {}),
    !riskGrade ||
      (facts.riskGrade === undefined
        ? [{ kind: "riskGrade" }]
        : isWithin(riskGrade, facts.riskGrade)),
  ];
}

function decideCondition(condition: RequirementCondition, facts: RequirementFacts): Reach {
  const parts = listParts(condition, facts);

  if (parts.includes(false)) {
    return { reaches: "no" };
  }

  const unknown = parts.flatMap((part) => (typeof part === "boolean" ? [] : part));

  // Where it is, or how many do it, only matters to a company that does this, so that's asked first.
  const activities = unknown.filter(({ kind }) => kind === "does");
  const missing = activities.length > 0 ? activities : unknown;

  return missing.length > 0 ? { missing, reaches: "maybe" } : { reaches: "yes" };
}

function toMaybe(reaches: readonly Reach[]): Reach | null {
  const missing = reaches.flatMap((reach) => (reach.reaches === "maybe" ? reach.missing : []));
  const once = [...new Map(missing.map((fact) => [getLawQuestionKey(fact), fact])).values()];
  return once.length > 0 ? { missing: once, reaches: "maybe" } : null;
}

export function decideConditions(
  conditions: readonly RequirementCondition[],
  facts: RequirementFacts,
): Reach {
  const decided = conditions.map((condition) => decideCondition(condition, facts));

  if (decided.length === 0 || decided.some(({ reaches }) => reaches === "yes")) {
    return { reaches: "yes" };
  }

  return toMaybe(decided) ?? { reaches: "no" };
}

/** Whether a company has anybody of this group. */
export function decideGroup({ reaches }: LawGroup, facts: RequirementFacts): Reach {
  return decideConditions(reaches, facts);
}

function decideGroups(groups: readonly LawGroup[], facts: RequirementFacts): Reach {
  const decided = groups.map((group) => decideGroup(group, facts));

  return decided.some(({ reaches }) => reaches === "yes")
    ? { reaches: "yes" }
    : (toMaybe(decided) ?? { reaches: "no" });
}

/** A law leaves a company out only by an exception it's surely in. One it may be in is asked about. */
function decideExceptions({ who: { except = [] } }: LawCard, facts: RequirementFacts): Reach {
  const decided = except.map((clause) => decideCondition(clause.for, facts));

  if (decided.some(({ reaches }) => reaches === "yes")) {
    return { reaches: "no" };
  }

  return toMaybe(decided) ?? { reaches: "yes" };
}

export function decideReach(card: LawCard, facts: RequirementFacts): Reach {
  const here = decidePlace(card.places, facts.place);
  const groups = decideGroups(card.groups, facts);

  if (here === false || groups.reaches === "no") {
    return { reaches: "no" };
  }

  // A city's own law matters only to a company that does what it's about, so that may be asked first.
  if (here !== true) {
    return toMaybe([groups, { missing: here, reaches: "maybe" }]) ?? groups;
  }

  return groups.reaches === "yes" ? decideExceptions(card, facts) : groups;
}

/** What isn't known doesn't hold. */
export function holdsFor(condition: RequirementCondition, facts: RequirementFacts): boolean {
  return decideCondition(condition, facts).reaches === "yes";
}

/** One a company didn't say its state or its city for could be any of them. */
function mayCover({ city, region, ...place }: RequirementPlace, known: KnownPlace): boolean {
  return covers(
    {
      ...place,
      ...(!isCityOpen(city, known) && { city }),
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
  const { groups: _groups, places, ...rest } = condition ?? {};
  const isThere = !places || places.some((place) => mayCover(place, facts.place));
  return isThere && decideCondition(rest, facts).reaches !== "no";
}

/** For a claim's clause: a city nobody said could be the one it's about, and a person is only in their own groups. */
export function decideClause(
  condition: RequirementCondition | undefined,
  facts: RequirementFacts,
): Reach["reaches"] {
  if (!condition || holdsFor(condition, facts)) {
    return "yes";
  }

  const isTheirs =
    !condition.groups ||
    !facts.groups ||
    condition.groups.some((group) => facts.groups?.includes(group));

  return isTheirs && mayHoldFor(condition, facts) ? "maybe" : "no";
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
