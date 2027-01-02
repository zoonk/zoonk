import { isCountryCode } from "@zoonk/utils/countries";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { ACTIVITIES, NEEDS } from "./requirement-contract";
import { SUBJECTS } from "./subjects";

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

export const wordsSchema = z
  .partialRecord(localeSchema, textSchema)
  .and(z.object({ en: textSchema }));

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

/** Every key has to hold; within a list, one is enough. A place is a country or its state: a city is only named. @internal */
export const conditionSchema = z.strictObject({
  /** Of this card's own `groups`. */
  groups: z.array(idSchema).min(1).optional(),
  places: z.array(placeSchema).min(1).optional(),
  /** Of this card's own `schedules`. */
  schedules: z.array(idSchema).min(1).optional(),
});

/** The article's own words are in its text's `articles`, so a claim always has them. */
const sourceSchema = z.strictObject({ article: textSchema, text: idSchema });

/** What only some of its places read after it, so no company hears another country's law. */
const alsoInSchema = z
  .array(
    z.strictObject({
      places: z.array(placeSchema).min(1),
      who: wordsSchema.optional(),
      words: wordsSchema.optional(),
    }),
  )
  .min(1)
  .optional();

const clauseSchema = z.strictObject({
  alsoIn: alsoInSchema,
  /** Only for these companies and people; left out, for everybody the card is for. */
  for: conditionSchema.optional(),
  from: z.array(sourceSchema).min(1),
  /** The day it starts to apply, while that's ahead of the day the text was read. */
  since: z.iso.date().optional(),
  /**
   * A condition nobody is asked about, such as “25 seats or more”. Every screen says it beside the clause, and no
   * date is made of one that has it.
   */
  when: wordsSchema.optional(),
});

/**
 * One thing a screen says of a law. `says`: its text does. `silent`: we read the whole text and it doesn't.
 * `notRead`: we don't know, which is never shown as the law asking for nothing. The first clause that's about
 * a company is its answer, and the last one is about everybody else.
 */
function claimSchema<Shape extends z.ZodRawShape>(body: Shape) {
  return z
    .array(
      z.discriminatedUnion("kind", [
        clauseSchema.extend({ kind: z.literal("says"), ...body }),
        z.strictObject({
          for: conditionSchema.optional(),
          kind: z.literal("silent"),
          read: z.array(idSchema).min(1),
        }),
        z.strictObject({ for: conditionSchema.optional(), kind: z.literal("notRead") }),
      ]),
    )
    .min(1);
}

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
  /** What each article we cite says, copied from the text. " … " stands for what we left out. */
  articles: z.record(textSchema, textSchema).optional(),
  id: idSchema,
  name: textSchema,
  /** Whose law it is, on a card of several places: one, or a few such as the nations of Great Britain. Without it, it's for them all. */
  place: z.union([placeSchema, z.array(placeSchema).min(1)]).optional(),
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
  /** What it's about, by the library's own name for it (`LIBRARY_PICTURES`), so it has one before it's written. */
  picture: z.string().min(1),
  title: wordsSchema,
});

const languagesSchema = z.array(z.enum(["personsOwn", ...SUPPORTED_LOCALES])).min(1);

/**
 * `companySets`: the text asks for it and leaves the number to the company. `inWords`: it says something no number of
 * ours can, such as "when it's needed", "after four years in office" or "five days", so its `words` stand alone.
 */
const amountSchema = z.union([z.int().positive(), z.enum(["companySets", "inWords"])]);

/** Whichever comes first. */
const limitSchema = z.union([
  z.strictObject({ days: z.int().nonnegative() }),
  z.strictObject({ hoursWorked: z.int().positive() }),
  z.strictObject({ months: z.int().positive() }),
]);

/** What the numbers beside it can't say. */
const noteSchema = wordsSchema.optional();

/** The people a text means, and their own clocks: two groups never share a date the text doesn't give both. */
const groupSchema = z.strictObject({
  /** How often again, however long a certificate is good. */
  again: claimSchema({
    months: amountSchema,
    /** Only for the first time it comes around, where the text says so. */
    monthsAtFirst: z.int().positive().optional(),
    /** Month and day a fixed twelve-month window opens for everybody. */
    windowOpens: z
      .string()
      .regex(/^\d{2}-\d{2}$/u)
      .optional(),
    words: noteSchema,
  }),
  alsoIn: alsoInSchema,
  /**
   * By when somebody new has it. Only `firstDay` becomes a date here. `newRole` is the day they take on what the group
   * is for: a job, a machine, a seat. `event`: anything else, such as a new owner, which its `words` say whole.
   */
  first: claimSchema({
    countedFrom: z.enum(["event", "firstDay", "newRole"]),
    /** None when the text says "soon", or counts from an event, which its `words` then do. */
    limits: z.array(limitSchema),
    words: noteSchema,
  }),
  from: z.array(sourceSchema).min(1),
  /** Until when a certificate is good. The day printed on one wins. */
  holds: claimSchema({
    months: z.int().positive(),
    monthsAtFirst: z.int().positive().optional(),
    words: noteSchema,
  }),
  id: idSchema,
  /** Everybody who works there, so nobody has to be picked. */
  isEveryone: z.literal(true).optional(),
  /** The least time a text sets. */
  lasts: claimSchema({
    minutes: amountSchema,
    mostPerDay: z.int().positive().optional(),
    round: z.enum(["again", "first"]).optional(),
    words: noteSchema,
  }),
  /** Whoever leads people, whom we know without asking. */
  leads: z.literal(true).optional(),
  /** Where a text names them, when it isn't everywhere the card is for. */
  places: z.array(placeSchema).min(1).optional(),
  /**
   * Finds them by asking, where no list a company has tells who they are, such as people under 18. They're in
   * the first group too, and the sooner date is theirs.
   */
  question: wordsSchema.optional(),
  /** The day the whole duty starts, while that's ahead. */
  since: z.iso.date().optional(),
  /** What brings it back before its time: a new danger, a mistake somebody saw. */
  starts: claimSchema({ words: wordsSchema }),
  who: wordsSchema,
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

const proofSchema = z.strictObject({
  /** Every clause that's about a company, together. */
  keepFor: claimSchema({
    /**
     * `leaving`: after the person's last day, so it's kept all the time they're there. `event`: from a day we don't
     * know, such as a signature, which its `words` say whole. It's kept as if that were their last day.
     */
    after: z.enum(["event", "expiry", "leaving", "training"]),
    days: z.int().positive().optional(),
    words: noteSchema,
    years: z.int().nonnegative(),
  }),
  /** Every clause that's about a company, together. */
  keeps: claimSchema({ fields: z.array(z.enum(PROOF_FIELDS)), words: noteSchema }),
});

const whoSchema = z.strictObject({
  alsoIn: alsoInSchema,
  /** Those with a law of their own, whom it's for there, and nothing decides who's in one. */
  cities: z
    .array(
      z.strictObject({
        from: z.array(sourceSchema).min(1),
        /** So the city's rule and its state's don't stand on one list under one name. */
        name: wordsSchema,
        place: placeSchema.extend({ city: textSchema }),
        words: wordsSchema,
      }),
    )
    .min(1)
    .optional(),
  from: z.array(sourceSchema).min(1),
  /** Whom it leaves out, said near the top of its page. */
  leavesOut: z
    .array(
      clauseSchema.omit({ since: true, when: true }).extend({
        /** The part of its article that says so, where the rest is about something else. */
        quote: textSchema.optional(),
        words: wordsSchema,
      }),
    )
    .min(1)
    .optional(),
  /**
   * Whom it's for with its number, for a row of a list: the first one that's about the place. The first group's `who`
   * stands there when there's none.
   */
  line: z
    .array(z.strictObject({ for: conditionSchema.optional(), words: wordsSchema }))
    .min(1)
    .optional(),
  words: wordsSchema,
});

/**
 * One of the ways a law treats a company, by its size or where its people work, each with dates of its own. The
 * company picks which is its own as it adds the law, and says "I don't know yet" while it can't.
 */
const scheduleSchema = z.strictObject({
  from: z.array(sourceSchema).min(1),
  id: idSchema,
  words: wordsSchema,
});

export const requirementSchema = z.strictObject({
  asks: z.array(askSchema).min(1),
  /** Whether `asks` is all the text asks, or there may be more we haven't read. */
  asksMore: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("notRead") }),
    z.strictObject({ kind: z.literal("silent"), read: z.array(idSchema).min(1) }),
  ]),
  /**
   * `law`: a law tells the company to train or inform its people. `defense`: no law orders it, and
   * having done it counts for the company when a court or an authority judges. `goodPractice`: neither.
   * `maybe`: we couldn't open or settle the text that would say, so `who` says what's open.
   */
  basis: z.enum(["defense", "goodPractice", "law", "maybe"]),
  /** What has to be there before anybody is trained, or be handed out with it. Any other `needs` can come later. */
  before: claimSchema({ need: z.enum(NEEDS).optional(), words: wordsSchema }),
  /** The oldest first. Companies see it by its day. */
  changes: z.array(changeSchema).min(1).optional(),
  /** `mark` is the least share of right answers the text sets, from 0 to 1. */
  check: z.array(checkSchema),
  coming: z.array(comingSchema).min(1).optional(),
  /** What a company that doesn't do it risks. */
  cost: claimSchema({ words: wordsSchema }),
  /** The first is the one most companies mean. */
  groups: z.array(groupSchema).min(1),
  id: idSchema,
  /**
   * What it says in one of its states alone: whom it's for there and, where its name says several, its name. A company
   * is never told about the others.
   */
  inPlace: z
    .array(
      z.strictObject({
        name: wordsSchema.optional(),
        place: placeSchema.omit({ city: true }),
        who: wordsSchema,
      }),
    )
    .min(1)
    .optional(),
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
  online: claimSchema({ words: wordsSchema }),
  /** The companies a law does order to train, on a card whose `basis` is weaker for the rest. */
  orderedFor: z
    .array(clauseSchema.omit({ when: true }).extend({ words: wordsSchema }))
    .min(1)
    .optional(),
  places: z.array(placeSchema).min(1),
  proof: proofSchema,
  schedules: z.array(scheduleSchema).min(2).optional(),
  subject: z.enum(SUBJECTS),
  texts: z.array(officialTextSchema).min(1),
  who: whoSchema,
  /** What it's listed under. Left out, it's for people whatever they do. */
  work: z.array(z.enum(ACTIVITIES)).min(1).optional(),
});

/** A law we have no course for. Its lines still say what a screen may teach and what a person has to. */
export const lawWithoutCourseSchema = requirementSchema.omit({ lessons: true });
