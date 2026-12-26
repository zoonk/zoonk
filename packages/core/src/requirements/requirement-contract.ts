import { type z } from "zod";
import { type lawWithoutCourseSchema, type requirementSchema } from "./requirement-schema";

export const COMPANY_FACTS = [
  /** Under California's consumer privacy law. */
  "coveredByCcpa",
  /** The nearest clinic or hospital is far from where people work. */
  "farFromHospital",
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
  /** Essential or important under the European Union's NIS2 directive. */
  "inNis2Scope",
  /** Over the headcount and the turnover in article 17 of France's Sapin II law. */
  "inSapin2Scope",
  "isFirstCipa",
  /** Two of three: over £36 million in sales, £18 million in assets or 250 employees. */
  "largeUkOrganization",
  /** Its own look at first aid says it needs trained people, not only somebody in charge. */
  "needsFirstAiders",
  "openToPublic",
  /** Pays the lower wage a place allows for people who get tips. */
  "paysTippedWage",
  /** With England's Care Quality Commission. */
  "registeredWithCqc",
  "takesCards",
  "usesHiringAi",
] as const;

export const KINDS_OF_WORK = [
  "accountsOrHomes",
  "alcohol",
  "callCenter",
  "chemicals",
  "children",
  "cleaning",
  "construction",
  "consumerFinance",
  "dangerousGoods",
  "electricity",
  "foodService",
  "forklifts",
  "fuel",
  "healthCare",
  "heat",
  "heights",
  "hotel",
  "lifting",
  "machines",
  "nightlife",
  "office",
  "protectiveEquipment",
  "restaurantOrBar",
  "retail",
  "selfServiceStore",
  "warehouse",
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
export type KindOfWork = (typeof KINDS_OF_WORK)[number];
export type LawNeed = (typeof NEEDS)[number];
export type LawCardChange = NonNullable<LawCard["changes"]>[number];
export type RequirementCondition = LawCard["who"]["conditions"][number];
export type RequirementPlace = LawCard["places"][number];
export type ProofField = LawCard["proof"]["shows"][number]["fields"][number];
export type RequirementRole = NonNullable<RequirementCondition["roles"]>[number];
