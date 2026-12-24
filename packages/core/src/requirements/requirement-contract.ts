import { isCountryCode } from "@zoonk/utils/countries";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";

const SUBJECTS = [
  "aiAtWork",
  "aiOversight",
  "callCenter",
  "cardPayments",
  "checkout",
  "construction",
  "corruption",
  "customerData",
  "cyberDirectors",
  "deskWork",
  "equalTreatment",
  "fire",
  "firstAid",
  "food",
  "forklifts",
  "fraud",
  "harassment",
  "healthPrivacy",
  "heights",
  "lgbtiEquality",
  "machines",
  "phishing",
  "preventiveHealth",
  "protectiveEquipment",
  "safetyBasics",
  "safetyCommittee",
  "sexualViolence",
  "shopViolence",
  "workViolence",
] as const;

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

const ROLES = [
  "aiOverseer",
  "callCenterManager",
  "callCenterOperator",
  "checkoutOperator",
  "cipaMember",
  "constructionWorker",
  "director",
  "equipmentWearer",
  "firstAider",
  "foodHandler",
  "foodLead",
  "forkliftDriver",
  "heightWorker",
  "kitchenCleaner",
  "machineMaintainer",
  "machineOperator",
  "manager",
  "nr5Representative",
  "privacyRequestHandler",
  "recruiter",
  "screenUser",
] as const;

const PROOF_FIELDS = [
  "accessLog",
  "attendanceList",
  "content",
  "courseMaterial",
  "date",
  "hours",
  "instructorQualifications",
  "instructorResume",
  "instructors",
  "jobTitle",
  "personName",
  "personSignature",
  "place",
  /** The person's word that the notice came in the language they chose. */
  "primaryLanguage",
  "reusedTraining",
  "technicalLeadSignature",
  "testResult",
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

const MIN_LESSONS = 4;
const MAX_LESSONS = 8;

const localeSchema = z.enum(SUPPORTED_LOCALES);
const idSchema = z.string().regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u);
const textSchema = z.string().trim().min(1);

/** English, and each language of the card. */
const wordsSchema = z.partialRecord(localeSchema, textSchema).and(z.object({ en: textSchema }));

/** `EU` is every member state, less those a text doesn't bind; a region is the code after the country's in ISO 3166-2. */
const placeSchema = z.strictObject({
  city: textSchema.optional(),
  country: z.string().refine((code) => code === "EU" || isCountryCode(code)),
  except: z
    .array(z.string().refine((code) => isCountryCode(code)))
    .min(1)
    .optional(),
  region: textSchema.optional(),
});

const rangeSchema = z.strictObject({
  max: z.int().positive().optional(),
  min: z.int().positive().optional(),
});

/** Every key has to hold; within a list, one is enough. */
const conditionSchema = z.strictObject({
  company: z.enum(COMPANY_FACTS).optional(),
  people: rangeSchema.extend({ at: z.enum(["company", "region", "workplace"]) }).optional(),
  places: z.array(placeSchema).min(1).optional(),
  /** Brazil's NR-4 grade of the workplace's main activity, from 1 to 4. */
  riskGrade: rangeSchema.optional(),
  roles: z.array(z.enum(ROLES)).min(1).optional(),
  work: z.array(z.enum(KINDS_OF_WORK)).min(1).optional(),
});

const sourceSchema = z.strictObject({ article: textSchema, text: idSchema });

const clauseSchema = z.strictObject({
  /**
   * Only for these companies and people; left out, for everybody the card is for. In a list of
   * dates or minutes, a clause for some people replaces the one for everybody.
   */
  for: conditionSchema.optional(),
  from: z.array(sourceSchema).min(1),
  /** The day it starts to apply, while that's ahead of the day the text was read. */
  since: z.iso.date().optional(),
});

const lineSchema = clauseSchema.extend({
  id: idSchema,
  /** The least time a text sets for this line alone, inside the course's own minimum. */
  minutes: z.int().positive().optional(),
  words: wordsSchema,
});

/** Somebody in the room, never a screen. */
const personLineSchema = lineSchema.extend({
  by: z.literal("person"),
  /** Who may do it. */
  who: wordsSchema,
});

const askSchema = z.discriminatedUnion("by", [
  lineSchema.extend({ by: z.enum(["company", "lesson"]) }),
  personLineSchema,
]);

const officialTextSchema = z.strictObject({
  id: idSchema,
  /** What people call it: "Lei 14.457". */
  name: textSchema,
  readOn: z.iso.date(),
  title: textSchema,
  url: z.url({ protocol: /^https$/u }),
});

const checkSchema = clauseSchema.extend({
  mark: z.number().positive().max(1).nullable(),
  words: wordsSchema,
});

const lessonSchema = z.strictObject({
  covers: z.array(idSchema).min(1),
  /**
   * Where its words come from when the law only orders the training: an office's own page, a crime's article. We read
   * these again every week too, since a phone or a deadline in a lesson changes with them.
   */
  from: z.array(sourceSchema).min(1).optional(),
  title: wordsSchema,
});

const languagesSchema = z.array(z.enum(["personsOwn", ...SUPPORTED_LOCALES])).min(1);
const proofFieldsSchema = z.array(z.enum(PROOF_FIELDS)).min(1);

/** `companySets`: the text asks for it and leaves the number to the company. */
const amountSchema = z.union([z.int().positive(), z.literal("companySets")]);

const timeSchema = z.strictObject({
  minimum: z.array(
    clauseSchema.extend({
      minutes: amountSchema,
      mostPerDay: z.int().positive().optional(),
      round: z.enum(["again", "first"]).optional(),
    }),
  ),
  words: wordsSchema,
});

const againSchema = clauseSchema.extend({
  months: amountSchema,
  /** Month and day a fixed twelve-month window opens for everybody. */
  windowOpens: z
    .string()
    .regex(/^\d{2}-\d{2}$/u)
    .optional(),
});

const firstSchema = clauseSchema.extend({
  /** `newRole` is the day somebody takes on what the card is for: a job, a machine, a seat. */
  countedFrom: z.enum(["firstDay", "newRole"]),
  /** 0 is before starting. */
  days: z.int().nonnegative(),
});

const whenSchema = z.strictObject({
  again: z.array(againSchema),
  first: z.array(firstSchema),
  /** What makes somebody do it again before the date. */
  onChange: z.array(clauseSchema.extend({ words: wordsSchema })),
  words: wordsSchema,
});

const changeSchema = clauseSchema.extend({
  /**
   * Our lessons changed with it, so whoever took the course reads what's new. Set it once the new lessons are
   * written: it moves the course's version.
   */
  inLessons: z.boolean(),
  since: z.iso.date(),
  /** What changes and from when, as a title: "New York asks for a signature from February 18". */
  words: wordsSchema,
});

/** Decided, or ordered by a law, with no day yet. Once it has one it's a change. */
const comingSchema = clauseSchema.omit({ since: true }).extend({ words: wordsSchema });

const keepSchema = clauseSchema.extend({
  after: z.enum(["expiry", "training"]),
  /** Left out, the whole record. */
  fields: proofFieldsSchema.optional(),
  years: z.int().positive(),
});

const proofSchema = z.strictObject({
  keep: z.array(keepSchema),
  shows: z.array(clauseSchema.extend({ fields: proofFieldsSchema })),
  words: wordsSchema,
});

const whoSchema = z.strictObject({
  /** One is enough. Everybody in the place when there's none. */
  conditions: z.array(conditionSchema),
  from: z.array(sourceSchema).min(1),
  /** Who takes it, in a few words. */
  people: wordsSchema,
  words: wordsSchema,
});

export const requirementSchema = z.strictObject({
  asks: z.array(askSchema).min(1),
  /**
   * `law`: a law tells the company to train or inform its people. `defense`: no law orders it, and
   * having done it counts for the company when a court or an authority judges. `goodPractice`: neither.
   */
  basis: z.enum(["defense", "goodPractice", "law"]),
  /** What changed in the law since its course was first written, the oldest first. Companies see it by its day. */
  changes: z.array(changeSchema).min(1).optional(),
  /** A test the text asks for. `mark` is the least share of right answers it sets, from 0 to 1. */
  check: z.array(checkSchema),
  /** What's on its way and has no day, so nobody is surprised. */
  coming: z.array(comingSchema).min(1).optional(),
  id: idSchema,
  /** The place's own languages, which every text a person reads has beside English. */
  languages: z.array(localeSchema).min(1),
  /** Covering a company's line teaches it, and the company still does it. */
  lessons: z.array(lessonSchema).min(MIN_LESSONS).max(MAX_LESSONS),
  name: wordsSchema,
  /** What the company tells us before the course can be given. */
  needs: z.array(
    z.strictObject({
      id: z.enum(NEEDS),
      /** Asked for, and the course can be given without it: "if you have them". */
      isOptional: z.literal(true).optional(),
      words: wordsSchema,
    }),
  ),
  /** Days people must hear about a change to the course or the policy before it applies. */
  notice: z.array(clauseSchema.extend({ days: z.int().positive() })),
  /** The languages the training has to be offered in. */
  offeredIn: z.array(clauseSchema.extend({ languages: languagesSchema })),
  /** Whether it can be taught on a screen, and what can't. Nothing in `from` when no text says. */
  online: z.strictObject({ from: z.array(sourceSchema), words: wordsSchema }),
  /** The companies a law does order to train, on a card whose `basis` is weaker for the rest. */
  orderedFor: z
    .array(clauseSchema.extend({ for: conditionSchema, words: wordsSchema }))
    .min(1)
    .optional(),
  places: z.array(placeSchema).min(1),
  proof: proofSchema,
  subject: z.enum(SUBJECTS),
  /** The first is the one the card is known by. */
  texts: z.array(officialTextSchema).min(1),
  time: timeSchema,
  when: whenSchema,
  who: whoSchema,
});

/**
 * A law whose training only a person can give. We have no course for it: the company records who taught it,
 * when and where, and we keep its dates.
 */
export const inPersonRequirementSchema = requirementSchema
  .omit({ lessons: true })
  .extend({
    asks: z
      .array(
        z.discriminatedUnion("by", [
          personLineSchema,
          lineSchema.extend({ by: z.literal("company") }),
        ]),
      )
      .min(1),
  });

/** One whose lessons are ours. */
export type Requirement = z.infer<typeof requirementSchema>;
export type InPersonRequirement = z.infer<typeof inPersonRequirementSchema>;
export type LawCard = InPersonRequirement | Requirement;
export type CompanyFact = (typeof COMPANY_FACTS)[number];
export type KindOfWork = (typeof KINDS_OF_WORK)[number];
export type RequirementRole = (typeof ROLES)[number];
export type LawCardChange = z.infer<typeof changeSchema>;
export type LawNeed = (typeof NEEDS)[number];
export type ProofField = (typeof PROOF_FIELDS)[number];
export type RequirementCondition = z.infer<typeof conditionSchema>;
export type RequirementPlace = z.infer<typeof placeSchema>;
