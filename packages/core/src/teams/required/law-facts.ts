import { type TeamsCompany } from "@zoonk/db";
import { z } from "zod";
import { type RequirementFacts } from "../../requirements/applies-to";
import {
  COMPANY_FACTS,
  KINDS_OF_WORK,
  type KindOfWork,
} from "../../requirements/requirement-contract";

const MAX_RISK_GRADE = 4;

/** What `TeamsCompany.lawFacts` holds: what a company answered that its place, size and work don't say. */
export const lawFactsSchema = z.object({
  company: z.partialRecord(z.enum(COMPANY_FACTS), z.boolean()).default({}),
  people: z.partialRecord(z.enum(["region", "workplace"]), z.int().nonnegative()).default({}),
  riskGrade: z.int().min(1).max(MAX_RISK_GRADE).optional(),
  /** It said what it does, even when that was none of what we asked about. */
  saidWork: z.boolean().default(false),
  /** The questions it couldn't answer, so they aren't asked again. */
  skipped: z.array(z.string()).default([]),
});

export type LawFacts = z.output<typeof lawFactsSchema>;

export type PlacedCompany = Pick<
  TeamsCompany,
  "city" | "country" | "lawFacts" | "region" | "size" | "work"
>;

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
  return CITY_NAMES[typed.trim().toLowerCase()] ?? typed;
}

/** What a company said of itself, as a law's card asks it. */
export function toRequirementFacts(company: PlacedCompany): RequirementFacts {
  const { city, country, region, size } = company;
  const { company: facts, people, riskGrade, saidWork } = readLawFacts(company);
  const work = company.work.filter((kind) => isKindOfWork(kind));

  return {
    company: facts,
    people: { ...people, ...(size !== null && { company: size }) },
    place: { country, ...(city && { city: toCity(city) }), ...(region && { region }) },
    riskGrade,
    ...((work.length > 0 || saidWork) && { work }),
  };
}

/** The same for one person there. Leading a team is the only thing we know that a law asks more of. */
export function toPersonFacts(
  company: PlacedCompany,
  { leads }: { leads: boolean },
): RequirementFacts {
  return { ...toRequirementFacts(company), roles: leads ? ["manager"] : [] };
}
