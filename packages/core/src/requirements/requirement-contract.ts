import { type z } from "zod";
import { type inPersonRequirementSchema, type requirementSchema } from "./requirement-schema";

/** Facts about the whole company that its place, size and kind of work don't settle. */
export const COMPANY_FACTS = [
  /** Under California's consumer privacy law. */
  "coveredByCcpa",
  /** Works with health records on behalf of a health care company. */
  "handlesHealthRecords",
  "hasCipa",
  "hasDataOfficer",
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
  "takesCards",
  "usesHiringAi",
] as const;

export const KINDS_OF_WORK = [
  "callCenter",
  "construction",
  "consumerFinance",
  "foodService",
  "forklifts",
  "healthCare",
  "heights",
  "machines",
  "office",
  "protectiveEquipment",
  "restaurantOrBar",
  "retail",
  "selfServiceStore",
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

/** One whose lessons are ours. */
export type Requirement = z.infer<typeof requirementSchema>;
export type InPersonRequirement = z.infer<typeof inPersonRequirementSchema>;
export type LawCard = InPersonRequirement | Requirement;
export type CompanyFact = (typeof COMPANY_FACTS)[number];
export type KindOfWork = (typeof KINDS_OF_WORK)[number];
export type LawNeed = (typeof NEEDS)[number];
export type LawCardChange = NonNullable<LawCard["changes"]>[number];
export type RequirementCondition = LawCard["who"]["conditions"][number];
export type RequirementPlace = LawCard["places"][number];
export type ProofField = LawCard["proof"]["shows"][number]["fields"][number];
export type RequirementRole = NonNullable<RequirementCondition["roles"]>[number];
