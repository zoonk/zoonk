import { type z } from "zod";
import { type lawWithoutCourseSchema, type requirementSchema } from "./requirement-schema";

/** What a company answers with yes or no, each because a law's own words turn on it. */
export const COMPANY_FACTS = [
  /** Under California's consumer privacy law. */
  "coveredByCcpa",
  /** People drink alcohol at its place. A shop that sells it to take away says no. */
  "drinksThere",
  /** It, or somebody for it, bills health plans by computer, or asks them whether they cover somebody. */
  "dealsWithInsurersOnline",
  /** Within the last six months. Spain counts them. */
  "endedContracts",
  "followsSafetyProgram",
  /** Works with health records on behalf of a health care company. */
  "handlesHealthRecords",
  "hasCipa",
  /** France's elected staff committee, the CSE. */
  "hasCse",
  "hasDataOfficer",
  /** For the people who work there to use. */
  "hasExtinguishers",
  "hasLoneWorkers",
  "hasNr5Representative",
  /** Germany teaches them about dangers twice as often. */
  "hasPeopleUnder18",
  /** New York's, which people there set up themselves. */
  "hasSafetyCommittee",
  /** A clinic or hospital near work treats whoever gets hurt there. */
  "helpNearby",
  /** A hospital, a care home with nurses, care at home, an ambulance or a drug treatment program. */
  "hospitalOrHomeCare",
  /** Essential or important under the European Union's NIS2 directive. */
  "inNis2Scope",
  /** Over the headcount and the turnover in article 17 of France's Sapin II law. */
  "inSapin2Scope",
  "isFirstCipa",
  "isGroceryStore",
  /** Information about people's health, whatever it does with it. */
  "keepsHealthInformation",
  /** Card, account or ID numbers of anybody who lives in Massachusetts, wherever the company is. */
  "keepsMassachusettsData",
  /** Two of three: over £36 million in sales, £18 million in assets or 250 employees. */
  "largeUkOrganization",
  /** Its own look at first aid says it needs trained people, not only somebody in charge. */
  "needsFirstAiders",
  "openToPublic",
  /** Pays the lower wage a place allows for people who get tips. */
  "paysTippedWage",
  /** With England's Care Quality Commission. */
  "registeredWithCqc",
  /** To take away, between 10 pm and 8 am, which France gives a permit of its own. */
  "sellsAlcoholAtNight",
  /** A dentist or a specialist who sends on whoever may have an illness that travels by air. */
  "screensForInfections",
  /** Every food it sells comes packaged by somebody else. */
  "sellsOnlyPackagedFood",
  "takesCards",
  "usesHiringAi",
] as const;

/**
 * What may be true of one of a company's workplaces and not of another, so it says everywhere, in some or nowhere.
 * Every fact that leaves somebody out of a law is one of these.
 */
const WORKPLACE_FACTS: ReadonlySet<(typeof COMPANY_FACTS)[number]> = new Set([
  "followsSafetyProgram",
  "hasExtinguishers",
  "helpNearby",
  "hospitalOrHomeCare",
  "isGroceryStore",
  "openToPublic",
  "screensForInfections",
  "sellsOnlyPackagedFood",
]);

/** Where a company's people spend their day, whoever owns the place: whoever cleans a shop works in one. */
const WORKPLACES = [
  "callCenter",
  "children",
  "healthCare",
  "hotel",
  "nightlife",
  "office",
  "restaurantOrBar",
  "retail",
  "selfServiceStore",
  /** Or drug treatment: where infections that travel by air are likelier. */
  "shelterOrJail",
  "warehouse",
] as const;

const TASKS = [
  "accountsOrHomes",
  "alcohol",
  /** Where germs come from besides people who are ill. */
  "animalsOrWaste",
  "buildingWork",
  "chemicals",
  "cleansBuildings",
  "consumerFinance",
  "couldFall",
  "dangerousGoods",
  "electricity",
  /** More than fuel: solvents and gas too. */
  "flammables",
  "food",
  "forklifts",
  "fuel",
  "guards",
  "heat",
  /** Brazil's own line, where falling from lower than that isn't in its rule. */
  "heightsOver2Meters",
  "lifting",
  /** More than 4 hours in a row, every day. */
  "longScreenDays",
  /** 85 decibels, where people beside each other have to shout. */
  "loudNoise",
  "machines",
  /** Meat, milk, fish, eggs, ice cream and the like, which a sealed package keeps from their hands. */
  "openFood",
  "protectiveEquipment",
  /** For other companies, as a business. */
  "recruitsForOthers",
  "respirators",
  /** A big part of the day, wherever that is. A cash register isn't one. */
  "screens",
  /** What Europe calls work equipment, down to a stepladder. */
  "tools",
  /** Enough of them in one place that a leak is a disaster, which has a safety rule of its own. */
  "tonsOfChemicals",
  "touchesBlood",
  "usesAi",
  /** A tool in their hands or a seat that shakes them. */
  "vibration",
] as const;

/** What somebody there does. */
export const ACTIVITIES = [...WORKPLACES, ...TASKS] as const;

/** The people a law counts, which are never simply "how many are you". */
export const COUNTS = [
  /** Everybody who works for the company. */
  "company",
  /** Contractors it uses regularly, volunteers and unpaid interns count too. */
  "countedInCalifornia",
  /** Spain's: fixed-term contracts that ended in the last six months count too. */
  "countedInSpain",
  "hotelRooms",
  "inState",
  "inWorkplace",
  /** At any given time in the fullest place, which two shifts of six never make twelve. */
  "inWorkplaceAtOnce",
  /** New York City's: contractors it uses regularly count too. */
  "peopleWithContractors",
  /** At the fullest moment, customers too. France's fire rules count whoever is there. */
  "peopleWithVisitors",
  "restaurantSeats",
  "screensInPlace",
  /** Whoever works in a shop, and not in the office behind it. */
  "shopStaffInState",
  /** Every company of the same owner together. */
  "warehouseStaffInPlace",
  "warehouseStaffInState",
] as const;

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
export type CompanyFact = (typeof COMPANY_FACTS)[number];
export type Activity = (typeof ACTIVITIES)[number];
export type Count = (typeof COUNTS)[number];
export type OfficialText = LawCard["texts"][number];
export type LawNeed = (typeof NEEDS)[number];
export type LawCardChange = NonNullable<LawCard["changes"]>[number];
export type LawGroup = LawCard["groups"][number];
export type RequirementCondition = LawGroup["reaches"][number];
export type RequirementPlace = LawCard["places"][number];
export type Said<Claim extends readonly { kind: string }[]> = Extract<
  Claim[number],
  { kind: "says" }
>;
export type ProofField = Said<LawCard["proof"]["keeps"]>["fields"][number];

export function isActivity(value: string): value is Activity {
  return ACTIVITIES.some((known) => known === value);
}

export function isWorkplaceFact(fact: CompanyFact): boolean {
  return WORKPLACE_FACTS.has(fact);
}

export function isWorkplace(activity: Activity): boolean {
  return WORKPLACES.some((known) => known === activity);
}
