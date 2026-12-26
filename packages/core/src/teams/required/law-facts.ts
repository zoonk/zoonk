import { type TeamsCompany, foundRow } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { type RequirementFacts } from "../../requirements/applies-to";
import { listGroups } from "../../requirements/clocks";
import {
  ACTIVITIES,
  type Activity,
  COMPANY_FACTS,
  COUNTS,
  type LawCard,
  isActivity,
} from "../../requirements/requirement-contract";
import { type Extent } from "../../requirements/where";
import { type CountsTeam } from "../access/count-team";
import { type Reads } from "../access/open-door";

const MAX_RISK_GRADE = 4;

export const extentSchema = z.enum(["all", "none", "some"]) satisfies z.ZodType<Extent>;

/** What `TeamsCompany.lawFacts` holds: what a company answered that its place, size and work don't say. */
const lawFactsSchema = z.object({
  /** Cities with a law of their own, and how many of its people work in each. */
  cities: z.record(z.string(), extentSchema).default({}),
  counts: z.partialRecord(z.enum(COUNTS), z.int().nonnegative()).default({}),
  /** `some`: true of one of its workplaces and not of another. */
  is: z.partialRecord(z.enum(COMPANY_FACTS), z.union([z.boolean(), z.literal("some")])).default({}),
  /** What it said nobody there does. What's in neither this nor its `work` was never answered. */
  not: z.array(z.enum(ACTIVITIES)).default([]),
  riskGrade: z.int().min(1).max(MAX_RISK_GRADE).optional(),
  skipped: z.array(z.string()).default([]),
});

export type LawFacts = z.output<typeof lawFactsSchema>;

type WithHeadcount = { headcount: number | null; team: number };

export type PlacedCompany = Pick<
  TeamsCompany,
  "city" | "country" | "lawFacts" | "region" | "size" | "work"
> &
  WithHeadcount;

function toHeadcount({ size, team }: { size: number | null; team: number }): number | null {
  if (size !== null) {
    return Math.max(size, team);
  }

  return team > 1 ? team : null;
}

export async function readPlacedCompany(
  db: CountsTeam & Reads<"teamsCompanies">,
): Promise<TeamsCompany & WithHeadcount> {
  const [company, team] = await Promise.all([
    db.query.teamsCompanies.findFirst().then(foundRow),
    db.countTeam(),
  ]);

  return { ...company, headcount: toHeadcount({ size: company.size, team }), team };
}

export function readLawFacts({ lawFacts }: Pick<TeamsCompany, "lawFacts">): LawFacts {
  return lawFactsSchema.parse(lawFacts);
}

/** `picked` out of the ones it was shown, or, for a list it's only changing, out of the ones it had. */
export function withoutOthers(
  { not }: LawFacts,
  { others, picked }: { others: readonly Activity[]; picked: readonly Activity[] },
): Activity[] {
  const isPicked = new Set(picked);
  return [...new Set([...not, ...others])].filter((activity) => !isPicked.has(activity));
}

const CITY_NAMES: Readonly<Record<string, string>> = {
  bronx: "New York",
  brooklyn: "New York",
  chicago: "Chicago",
  manhattan: "New York",
  "new york": "New York",
  "new york city": "New York",
  nyc: "New York",
  queens: "New York",
  "sao paulo": "São Paulo",
  "staten island": "New York",
};

function toCity(typed: string): string {
  const [name = ""] = typed.split(",");
  return CITY_NAMES[normalizeString(name)] ?? typed;
}

/** A size nobody typed is only what we counted, or more. */
export function toRequirementFacts(company: PlacedCompany): RequirementFacts {
  const { city, country, region, size, team } = company;
  const { cities, counts, is, not, riskGrade } = readLawFacts(company);
  const does = company.work.filter((activity) => isActivity(activity));

  return {
    counts: {
      ...counts,
      ...(size === null ? { atLeast: team } : { company: Math.max(size, team) }),
    },
    does: Object.fromEntries([
      ...not.map((activity) => [activity, false] as const),
      ...does.map((activity) => [activity, true] as const),
    ]),
    is,
    place: { cities, country, ...(city && { city: toCity(city) }), ...(region && { region }) },
    riskGrade,
  };
}

function findCities(words: string): string[] {
  const spoken = ` ${normalizeString(words).replaceAll(/[^a-z]+/gu, " ")} `;

  return Object.entries(CITY_NAMES).flatMap(([name, city]) =>
    spoken.includes(` ${name} `) ? [city] : [],
  );
}

/**
 * There and in each city that it or where somebody works names. A shop in Chicago is in Chicago whatever
 * state its company is in.
 */
export function listPossibleFacts(
  company: PlacedCompany,
  workplace: string | null,
): RequirementFacts[] {
  const cities = findCities(`${company.city ?? ""} ${workplace ?? ""}`);
  const there = cities.map((city) => toRequirementFacts({ ...company, city, region: null }));

  return [
    toRequirementFacts(company),
    // Where they work is known, whatever the company said of that city.
    ...there.map(({ place, ...facts }) => ({
      ...facts,
      place: {
        ...place,
        cities: { ...place.cities, ...(place.city && { [place.city]: "all" as const }) },
      },
    })),
  ];
}

/**
 * Of one person, in one law. `lawGroup` is what whoever gave it said they are. Without it they're one of the first
 * group, and leading a team is the only other thing we know of anybody.
 */
export function toPersonFacts(
  company: PlacedCompany,
  { card, lawGroup, leads }: { card: LawCard | null; lawGroup: string | null; leads: boolean },
): RequirementFacts {
  const facts = toRequirementFacts(company);
  const groups = card ? listGroups(card, facts) : [];
  const main = groups.find(({ id }) => id === lawGroup) ?? groups.find((group) => !group.leads);

  return {
    ...facts,
    groups: groups.filter((group) => group === main || (leads && group.leads)).map(({ id }) => id),
  };
}
