import { type TeamsCompany } from "@zoonk/db";
import { z } from "zod";
import { type RequirementFacts } from "../../requirements/applies-to";
import {
  COMPANY_FACTS,
  KINDS_OF_WORK,
  type KindOfWork,
} from "../../requirements/requirement-contract";
import { type CountsTeam } from "../access/count-team";
import { type TeamsReads } from "../access/door-table";

const MAX_RISK_GRADE = 4;

/** What `TeamsCompany.lawFacts` holds: what a company answered that its place, size and work don't say. */
const lawFactsSchema = z.object({
  company: z.partialRecord(z.enum(COMPANY_FACTS), z.boolean()).default({}),
  people: z.partialRecord(z.enum(["region", "workplace"]), z.int().nonnegative()).default({}),
  riskGrade: z.int().min(1).max(MAX_RISK_GRADE).optional(),
  /** It said what it does, even when that was none of what we asked about. */
  saidWork: z.boolean().default(false),
  /** The questions it couldn't answer, so they aren't asked again. */
  skipped: z.array(z.string()).default([]),
});

export type LawFacts = z.output<typeof lawFactsSchema>;

type WithHeadcount = {
  /** How many work there, to show it. Null: nobody said, and only whoever opened it is in. */
  headcount: number | null;
  /** How many are on its list. */
  team: number;
};

export type PlacedCompany = Pick<
  TeamsCompany,
  "city" | "country" | "lawFacts" | "region" | "size" | "work"
> &
  WithHeadcount;

/** What the company typed, until more people than that are on its list. With nothing typed, whoever is on it. */
function toHeadcount({ size, team }: { size: number | null; team: number }): number | null {
  if (size !== null) {
    return Math.max(size, team);
  }

  return team > 1 ? team : null;
}

/** A company with its headcount, which is all a law's card needs of it. */
export async function readPlacedCompany(
  db: CountsTeam & { teamsCompany: TeamsReads<"TeamsCompany"> },
): Promise<TeamsCompany & WithHeadcount> {
  const [company, team] = await Promise.all([db.teamsCompany.findFirstOrThrow(), db.countTeam()]);
  return { ...company, headcount: toHeadcount({ size: company.size, team }), team };
}

export function readLawFacts({ lawFacts }: Pick<TeamsCompany, "lawFacts">): LawFacts {
  return lawFactsSchema.parse(lawFacts);
}

function isKindOfWork(kind: string): kind is KindOfWork {
  return KINDS_OF_WORK.some((known) => known === kind);
}

/** How people write a city whose own law a card names. */
const CITY_NAMES: Readonly<Record<string, string>> = {
  bronx: "New York",
  brooklyn: "New York",
  chicago: "Chicago",
  manhattan: "New York",
  "new york": "New York",
  "new york city": "New York",
  nyc: "New York",
  queens: "New York",
  "staten island": "New York",
};

function toCity(typed: string): string {
  const [name = ""] = typed.split(",");
  return CITY_NAMES[name.trim().toLowerCase()] ?? typed;
}

/** What a company said of itself, as a law's card asks it. A size nobody typed is only what we counted, or more. */
export function toRequirementFacts(company: PlacedCompany): RequirementFacts {
  const { city, country, region, size, team } = company;
  const { company: facts, people, riskGrade, saidWork } = readLawFacts(company);
  const work = company.work.filter((kind) => isKindOfWork(kind));

  return {
    company: facts,
    people: {
      ...people,
      ...(size === null ? { atLeast: team } : { company: Math.max(size, team) }),
    },
    place: { country, ...(city && { city: toCity(city) }), ...(region && { region }) },
    riskGrade,
    ...((work.length > 0 || saidWork) && { work }),
  };
}

/** The cities with a law of their own that some words name, such as "Chicago store". */
function findCities(words: string): string[] {
  const spoken = ` ${words.toLowerCase().replaceAll(/[^a-z]+/gu, " ")} `;

  return Object.entries(CITY_NAMES).flatMap(([name, city]) =>
    spoken.includes(` ${name} `) ? [city] : [],
  );
}

/**
 * What a company said of itself, there and in each city that it or where somebody works names. A shop in Chicago is
 * in Chicago whatever state its company is in.
 */
export function listPossibleFacts(
  company: PlacedCompany,
  workplace: string | null,
): RequirementFacts[] {
  const cities = findCities(`${company.city ?? ""} ${workplace ?? ""}`);
  const places = [company, ...cities.map((city) => ({ ...company, city, region: null }))];
  return places.map((place) => toRequirementFacts(place));
}

/** The same for one person there. Leading a team is the only thing we know that a law asks more of. */
export function toPersonFacts(
  company: PlacedCompany,
  { leads }: { leads: boolean },
): RequirementFacts {
  return { ...toRequirementFacts(company), roles: leads ? ["manager"] : [] };
}
