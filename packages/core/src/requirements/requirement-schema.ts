import { isCountryCode } from "@zoonk/utils/countries";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { COMPANY_FACTS, KINDS_OF_WORK, NEEDS } from "./requirement-contract";

const SUBJECTS = [
  "aiAtWork",
  "aiOversight",
  "alcohol",
  "asbestos",
  "bloodAndNeedles",
  "callCenter",
  "cardPayments",
  "checkout",
  "chemicals",
  "childrensFirstAid",
  "cleanersHarassment",
  "construction",
  "corruption",
  "customerData",
  "cyberDirectors",
  "dangerousGoods",
  "deskWork",
  "disabilityAwareness",
  "electricity",
  "equalTreatment",
  "fairHiring",
  "fire",
  "firstAid",
  "food",
  "forklifts",
  "fraud",
  "fuel",
  "harassment",
  "healthPrivacy",
  "heat",
  "heights",
  "hotelTrafficking",
  "jobSafety",
  "lgbtiEquality",
  "lifting",
  "loneWorkers",
  "machines",
  "moneyLaundering",
  "phishing",
  "preventiveHealth",
  "protectiveEquipment",
  "safetyBasics",
  "safetyCommittee",
  "sexualViolence",
  "shopViolence",
  "staffRepresentatives",
  "switchingOff",
  "tippedStaff",
  "womenAtRisk",
  "workViolence",
  "yearlyTraining",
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

const MIN_LESSONS = 4;
const MAX_LESSONS = 8;

const localeSchema = z.enum(SUPPORTED_LOCALES);
const idSchema = z.string().regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u);
const textSchema = z.string().trim().min(1);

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
  /** Does any work besides these. A company that says it does none of what we ask about does. */
  otherWorkThan: z.array(z.enum(KINDS_OF_WORK)).min(1).optional(),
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

const personLineSchema = lineSchema.extend({ by: z.literal("person"), who: wordsSchema });

const companyLineSchema = lineSchema.extend({
  by: z.literal("company"),
  /** The text asks for it again after so many months, so a tick counts only that long. */
  everyMonths: z.int().positive().optional(),
  /**
   * What we already keep that is this very thing, so nobody ticks it by hand. `part`: one of the card's
   * `needs`. `record`: who was trained, when and by whom.
   */
  keptAs: z.enum(["part", "record"]).optional(),
  todo: wordsSchema,
});

const askSchema = z.discriminatedUnion("by", [
  companyLineSchema,
  lineSchema.extend({ by: z.literal("lesson") }),
  personLineSchema,
]);

const officialTextSchema = z.strictObject({
  id: idSchema,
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
  days: z.int().nonnegative(),
});

const whenSchema = z.strictObject({
  again: z.array(againSchema),
  first: z.array(firstSchema),
  onChange: z.array(clauseSchema.extend({ words: wordsSchema })),
  words: wordsSchema,
});

const changeSchema = clauseSchema.extend({
  /**
   * Our lessons changed with it, so whoever took the course reads what's new. Set it once the new lessons are
   * written: it moves the course's version.
   */
  inLessons: z.boolean(),
  means: wordsSchema,
  since: z.iso.date(),
  /** What of it already happens here with nobody doing a thing. Only what our code does. */
  weDo: wordsSchema.optional(),
  words: wordsSchema,
});

/** Decided, or ordered by a law, with no day yet. Once it has one it's a change. */
const comingSchema = clauseSchema.omit({ since: true }).extend({ words: wordsSchema });

const keepSchema = clauseSchema.extend({
  after: z.enum(["expiry", "training"]),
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
  people: wordsSchema,
  words: wordsSchema,
});

export const requirementSchema = z.strictObject({
  asks: z.array(askSchema).min(1),
  /**
   * `law`: a law tells the company to train or inform its people. `defense`: no law orders it, and
   * having done it counts for the company when a court or an authority judges. `goodPractice`: neither.
   * `maybe`: we couldn't open or settle the text that would say, so `who` says what's open.
   */
  basis: z.enum(["defense", "goodPractice", "law", "maybe"]),
  /** The oldest first. Companies see it by its day. */
  changes: z.array(changeSchema).min(1).optional(),
  /** `mark` is the least share of right answers the text sets, from 0 to 1. */
  check: z.array(checkSchema),
  coming: z.array(comingSchema).min(1).optional(),
  id: idSchema,
  languages: z.array(localeSchema).min(1),
  lessons: z.array(lessonSchema).min(MIN_LESSONS).max(MAX_LESSONS),
  name: wordsSchema,
  needs: z.array(
    z.strictObject({
      id: z.enum(NEEDS),
      isOptional: z.literal(true).optional(),
      /** The text only wants it where people can get to it, so a company may say where that is instead of its words. */
      mayStayOnPaper: z.array(sourceSchema).min(1).optional(),
      /** An official one to start from. */
      template: sourceSchema.optional(),
      /** The text wants it there before the training, or handed out with it. Any other can come later. */
      wantedFirst: z.array(sourceSchema).min(1).optional(),
      /** What its text says of a company that has none, or of who has to get it. */
      without: z
        .strictObject({ from: z.array(sourceSchema).min(1), words: wordsSchema })
        .optional(),
      words: wordsSchema,
    }),
  ),
  /** Days people must hear about a change to the course or the policy before it applies. */
  notice: z.array(clauseSchema.extend({ days: z.int().positive() })),
  offeredIn: z.array(clauseSchema.extend({ languages: languagesSchema })),
  /** Nothing in `from` when no text says. */
  online: z.strictObject({ from: z.array(sourceSchema), words: wordsSchema }),
  /** The companies a law does order to train, on a card whose `basis` is weaker for the rest. */
  orderedFor: z
    .array(clauseSchema.extend({ for: conditionSchema, words: wordsSchema }))
    .min(1)
    .optional(),
  places: z.array(placeSchema).min(1),
  proof: proofSchema,
  subject: z.enum(SUBJECTS),
  texts: z.array(officialTextSchema).min(1),
  time: timeSchema,
  when: whenSchema,
  who: whoSchema,
});

/** A law we have no course for. Its lines still say what a screen may teach and what a person has to. */
export const lawWithoutCourseSchema = requirementSchema.omit({ lessons: true });
