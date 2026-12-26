import { type z } from "zod";
import { type lawWithoutCourseSchema, type requirementSchema } from "./requirement-schema";

/** What a company answers with yes or no, each because a law's own words turn on it. */
export const COMPANY_FACTS = [
  /** It, or somebody for it, sends claims to health plans by computer. */
  "billsElectronically",
  /** Bottles gas, or keeps more than 60 tons of it or 5,000 m³ of fuel: classes II and III of Brazil's NR-20. */
  "bigFuelSite",
  /** Under California's consumer privacy law. */
  "coveredByCcpa",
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
  /** The government found it in the report on wages that Brazil asks of 100 employees or more. */
  "hasPayGap",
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
  /** In São Paulo: over 750 m², over 12 meters tall, or for more than 250 people. */
  "inLargeBuilding",
  "isFirstCipa",
  /** Card, account or ID numbers of anybody who lives in Massachusetts, wherever the company is. */
  "keepsMassachusettsData",
  /** Sells fuel, or keeps over 1 ton of gas or 1,000 liters of fuel, where Brazil's NR-20 starts. */
  "keepsMuchFuel",
  /** Two of three: over £36 million in sales, £18 million in assets or 250 employees. */
  "largeUkOrganization",
  /** Its own look at first aid says it needs trained people, not only somebody in charge. */
  "needsFirstAiders",
  "openToPublic",
  /** Pays the lower wage a place allows for people who get tips. */
  "paysTippedWage",
  /** With England's Care Quality Commission. */
  "registeredWithCqc",
  /** Homes, over the size at which Brazil's council for real estate asks for training. */
  "sellsManyHomes",
  /** By Brazil's SESMT, the safety team a larger company has. It does what an NR-5 representative would. */
  "servedBySesmt",
  "takesCards",
  "usesHiringAi",
  "usesXrays",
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
  "openToPublic",
  "servedBySesmt",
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
  "warehouse",
] as const;

const TASKS = [
  "accountsOrHomes",
  "alcohol",
  "buildingWork",
  "chemicals",
  "cleansBuildings",
  /** Tanks, silos, manholes: few ways out, and air that can kill. */
  "confinedSpaces",
  "consumerFinance",
  "couldFall",
  "dangerousGoods",
  "electricity",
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
  "motorcycleDeliveries",
  "protectiveEquipment",
  "respirators",
  "touchesBlood",
] as const;

/** What somebody there does. */
export const ACTIVITIES = [...WORKPLACES, ...TASKS] as const;

/** The people a law counts, which are never simply "how many are you". */
export const COUNTS = [
  /** Everybody who works for the company. */
  "company",
  /** Spain's: contracts of the last six months and people from agencies count too. */
  "countedInSpain",
  "hotelRooms",
  "inState",
  "inWorkplace",
  /** At any given time in the fullest place, which two shifts of six never make twelve. */
  "inWorkplaceAtOnce",
  /** California's: contractors it uses regularly count too. */
  "peopleWithContractors",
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
