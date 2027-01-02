import { type z } from "zod";
import { type lawWithoutCourseSchema, type requirementSchema } from "./requirement-schema";

/** Where a company's people spend their day, whoever owns the place: whoever cleans a shop works in one. */
const WORKPLACES = [
  "retail",
  "restaurantOrBar",
  "hotel",
  "nightlife",
  "office",
  "callCenter",
  "warehouse",
  "healthCare",
  "children",
  "shelterOrJail",
] as const;

const TASKS = [
  "food",
  "alcohol",
  "careForPeople",
  "bloodOrGerms",
  "cleaning",
  "chemicals",
  "buildingWork",
  "electricity",
  "heights",
  "confinedSpaces",
  "machines",
  "forklifts",
  "lifting",
  "motorcycleDeliveries",
  "dangerousGoods",
  "fuel",
  "heat",
  "noise",
  "protectiveEquipment",
  "guards",
  "moneyOrHomes",
  "recruiting",
  "screens",
  "ai",
] as const;

/**
 * The kinds of work a company ticks and a law is listed under. They only sort a list: what a law's own words turn on
 * is on its card, and nobody is asked.
 */
export const ACTIVITIES = [...WORKPLACES, ...TASKS] as const;

export const NEEDS = [
  "aiTools",
  "contacts",
  "dataOfficer",
  "emergencyPlan",
  "equipment",
  "machines",
  "policy",
  "procedures",
  "questionsContact",
  "reportingChannel",
  "risks",
  "technicalLead",
  "workplaces",
] as const;

export type Requirement = z.infer<typeof requirementSchema>;
export type LawWithoutCourse = z.infer<typeof lawWithoutCourseSchema>;
export type LawCard = LawWithoutCourse | Requirement;
export type Activity = (typeof ACTIVITIES)[number];
export type OfficialText = LawCard["texts"][number];
export type LawNeed = (typeof NEEDS)[number];
export type LawCardChange = NonNullable<LawCard["changes"]>[number];
export type LawGroup = LawCard["groups"][number];
/** What a clause is decided by. Any other condition is its `when`, which a reader sees and nothing decides. */
export type LawCondition = NonNullable<LawCard["asks"][number]["for"]>;
export type RequirementPlace = LawCard["places"][number];
export type Said<Claim extends readonly { kind: string }[]> = Extract<
  Claim[number],
  { kind: "says" }
>;
export type ProofField = Said<LawCard["proof"]["keeps"]>["fields"][number];

export function isActivity(value: string): value is Activity {
  return ACTIVITIES.some((known) => known === value);
}

/** Where they are, and not what they do there. */
export function isWorkplace(activity: Activity): boolean {
  return WORKPLACES.some((known) => known === activity);
}
