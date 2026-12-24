import { z } from "zod";
import { dateRuleSchema, weekdaySchema } from "./date-rules";
import { placeWordsSchema } from "./place-words-schema";

const key = z.string().min(1);

/** By language tag. A place names things in its own languages, which the app may not speak. */
export const localizedSchema = z.record(z.string().min(2), z.string().min(1));
export type Localized = z.infer<typeof localizedSchema>;

/**
 * Where a rule was read. A value with no source isn't law: it's a common starting point, and the
 * school decides.
 */
const sourceSchema = z.strictObject({
  at: z.string().optional(),
  readOn: z.iso.date(),
  url: z.url(),
});
export type Source = z.infer<typeof sourceSchema>;

/** `for` lists stage or grade keys; without it a rule reaches every grade. The first match wins. */
const reach = { for: z.array(key).min(1).optional(), source: sourceSchema.optional() };

const share = z.number().min(0).max(1);

const gradeSchema = z.strictObject({
  age: z.int().nonnegative(),
  key,
  name: localizedSchema,
  short: z.string().min(1),
});
export type Grade = z.infer<typeof gradeSchema>;

export const stageSchema = z.strictObject({
  grades: z.array(gradeSchema).min(1),
  key,
  name: localizedSchema,
});
export type Stage = z.infer<typeof stageSchema>;

export const areaSchema = z.strictObject({ key, name: localizedSchema });

export const subjectSchema = z.strictObject({
  area: key.optional(),
  for: z.array(key).min(1).optional(),
  key,
  name: localizedSchema,
});

const termChoiceSchema = z.strictObject({
  count: z.int().min(1).max(12),
  key,
  name: localizedSchema.describe("Whole name of one term, with {n} for its number"),
  names: z
    .array(localizedSchema)
    .optional()
    .describe("Each term's own name, in order, where a number isn't what people say"),
  weights: z.array(z.number().positive()).optional(),
  words: placeWordsSchema.optional(),
});

export const numberScaleSchema = z
  .strictObject({
    ...reach,
    bands: z
      .array(z.strictObject({ from: z.number(), label: z.string().min(1) }))
      .optional()
      .describe("Labels shown for a number, best first, each from the worst number that earns it"),
    better: z.enum(["higher", "lower"]),
    key,
    kind: z.literal("number"),
    max: z.number(),
    min: z.number(),
    pass: z.number().optional(),
    resultStep: z.number().positive().optional(),
    rounding: z.enum(["down", "nearest", "up"]).default("nearest"),
    step: z.number().positive(),
  })
  .refine(
    ({ max, min, pass }) => min < max && (pass === undefined || (min <= pass && pass <= max)),
    "A scale goes from its lowest to its highest mark, with the pass mark between them",
  );
export type NumberScale = z.input<typeof numberScaleSchema>;

export const levelScaleSchema = z.strictObject({
  ...reach,
  key,
  kind: z.literal("levels"),
  levels: z
    .array(z.strictObject({ key, label: localizedSchema, value: z.number() }))
    .min(2)
    .refine(
      (levels) => new Set(levels.map(({ value }) => value)).size === levels.length,
      "Each level has its own value",
    )
    .describe("From the lowest to the highest"),
  pass: key.optional(),
});

const commentScaleSchema = z.strictObject({ ...reach, key, kind: z.literal("comment") });

export const scaleSchema = z
  .discriminatedUnion("kind", [numberScaleSchema, levelScaleSchema, commentScaleSchema])
  .meta({ id: "MarkScale" });
export type Scale = z.infer<typeof scaleSchema>;

const recoverySchema = z.strictObject({
  keep: z.enum(["average", "better", "latest"]),
  most: z.number().optional().describe("The best result a recovery can lead to"),
  source: sourceSchema.optional(),
});

export const passingSchema = z.discriminatedUnion("kind", [
  z.strictObject({ ...reach, kind: z.literal("always") }),
  z.strictObject({
    ...reach,
    by: z.enum(["area", "subject", "year"]),
    carry: z.int().nonnegative().default(0).describe("Failed subjects a student may take along"),
    council: z.boolean().default(false),
    kind: z.literal("marks"),
    recovery: recoverySchema.optional(),
  }),
  z.strictObject({
    ...reach,
    graduate: z.number().positive().optional(),
    kind: z.literal("credits"),
    parts: z.boolean().default(false).describe("A passed term earns its part of the credit"),
  }),
]);
export type Passing = z.infer<typeof passingSchema>;

const ATTENDANCE_MEANINGS = ["excused", "late", "not-expected", "present", "unexcused"] as const;

const attendanceCodeSchema = z.strictObject({
  key,
  label: localizedSchema,
  leftOut: z.boolean().default(false).describe("The law ignores this absence in the minimum"),
  meaning: z.enum(ATTENDANCE_MEANINGS),
  short: z.string().min(1),
  source: sourceSchema.optional(),
});

export const attendanceMinimumSchema = z.strictObject({
  ...reach,
  decides: z.boolean().default(true).describe("False when it's asked for but holds nobody back"),
  over: z.enum(["subject", "year"]),
  planFrom: share
    .optional()
    .describe("From here up to the minimum, a plan can still save the year"),
  share,
});
export type AttendanceMinimum = z.infer<typeof attendanceMinimumSchema>;

export const attendanceSchema = z.strictObject({
  codes: z.array(attendanceCodeSchema).min(1),
  inMark: z
    .array(z.strictObject({ ...reach, ignoreExcused: z.boolean(), weight: share }))
    .default([]),
  minimums: z.array(attendanceMinimumSchema).default([]),
  taken: z
    .array(
      z.strictObject({
        ...reach,
        every: z.enum(["day", "lesson", "session"]),
        sessionsADay: z.int().positive().default(1),
      }),
    )
    .min(1),
  warnAt: z
    .strictObject({ share, source: sourceSchema.optional() })
    .describe("The part of the allowed absences after which someone should know"),
});

export const yearMinimumSchema = z.strictObject({
  ...reach,
  amount: z.number().positive(),
  unit: z.enum(["days", "hours", "minutes", "sessions"]),
});

const MINUTES_A_DAY = 1440;

/** How long a school day is, which only a place that counts hours or minutes needs. */
export const dayLengthSchema = z.strictObject({
  ...reach,
  minutes: z.int().positive().max(MINUTES_A_DAY),
});

const MOST_WEEKS = 4;
const MOST_CLASS_DAYS = 10;

/**
 * How a timetable comes round. By week, day 1 is the first week's Monday and 8 the second's. By class day,
 * a day without classes doesn't use one up, as A and B days need.
 */
export const cycleSchema = z.discriminatedUnion("by", [
  z.strictObject({ by: z.literal("classDay"), days: z.int().min(2).max(MOST_CLASS_DAYS) }),
  z.strictObject({ by: z.literal("week"), weeks: z.int().min(1).max(MOST_WEEKS) }),
]);
export type Cycle = z.infer<typeof cycleSchema>;

const holidaySchema = z.strictObject({
  classes: z.boolean().default(false).describe("True cancels a holiday the parent place has"),
  key,
  name: localizedSchema,
  on: dateRuleSchema,
  source: sourceSchema.optional(),
});

export const reportCardSchema = z.strictObject({
  every: z.enum(["term", "year"]),
  shows: z.array(
    z.enum(["absences", "attendance", "bands", "comment", "meeting", "pass-mark", "terms"]),
  ),
  source: sourceSchema.optional(),
});

export const curriculumChoiceSchema = z.strictObject({
  for: z.array(key).min(1).optional(),
  framework: key,
  from: z.iso.date().optional(),
  subjects: z.array(key).min(1).optional(),
  to: z.iso.date().optional(),
});

export const AI_HELP = ["off", "with-teacher", "on"] as const;
export type AiHelp = (typeof AI_HELP)[number];

const paceSchema = z.tuple([z.int().positive(), z.int().positive()]);

/** The middle half of the students, in words read right a minute, by the part of the year it is. */
const readingPaceSchema = z.strictObject({
  end: paceSchema,
  for: z.array(key).min(1),
  language: z.string().min(2),
  middle: paceSchema,
  source: sourceSchema,
  start: paceSchema.optional(),
});

/** What a school may change, with the same shape: it's the last place in the chain. */
export const schoolChangesSchema = z
  .strictObject({
    areas: z.array(areaSchema),
    attendance: attendanceSchema,
    curricula: z.array(curriculumChoiceSchema),
    cycle: cycleSchema,
    dayLength: z.array(dayLengthSchema),
    holidays: z.array(holidaySchema).describe("Added to the parent's, by key"),
    languages: z.array(z.string().min(2)).min(1),
    minimums: z.array(yearMinimumSchema),
    passing: z.array(passingSchema).min(1),
    reportCard: reportCardSchema,
    rollOrder: z.enum(["first-name", "last-name", "number"]),
    scales: z.array(scaleSchema).min(1),
    stages: z.array(stageSchema).min(1),
    subjects: z.array(subjectSchema).min(1),
    terms: z
      .array(termChoiceSchema)
      .min(1)
      .describe("Usual ways to split the year; the first is used"),
    week: z.array(weekdaySchema).min(1).describe("Weekdays with classes"),
    year: z.strictObject({
      ends: dateRuleSchema,
      source: sourceSchema.optional(),
      starts: dateRuleSchema,
    }),
  })
  .partial();
export type SchoolChanges = z.input<typeof schoolChangesSchema>;

/** What a school keeps, in the kinds its page about students' data lists. */
export const KEPT = ["records", "work", "notes", "messages", "history"] as const;
export type Kept = (typeof KEPT)[number];

export const diarySchema = z.strictObject({
  certifies: localizedSchema.optional().describe("What the law has whoever signs it state"),
  here: z.array(z.string().min(1)).min(1).describe("Someone who was there, by the day's session"),
  signs: z.array(z.enum(["teacher", "principal"])).min(1),
  source: sourceSchema.optional(),
});

const keepSchema = z.strictObject({
  months: z.int().positive().nullable().describe("Null for as long as the school uses Zoonk"),
  source: sourceSchema.optional().describe("The law that asks for it, when one does"),
});

export const placeFileSchema = schoolChangesSchema.extend({
  absenceNotice: z
    .strictObject({
      counted: localizedSchema.describe(
        "What the numbers are of: on how many days attendance was taken, with {from} and {to}",
      ),
      done: localizedSchema.describe("Heads what the school did before writing"),
      law: z.string().min(1).describe("As the letter names it"),
      source: sourceSchema,
      title: localizedSchema,
      to: localizedSchema,
    })
    .optional()
    .describe(
      "Whom the law has a school tell once a student missed as much as `attendance.warnAt`. A person sends it",
    ),
  ai: z
    .array(z.strictObject({ ...reach, most: z.enum(AI_HELP) }))
    .optional()
    .describe("The most help a student may get from AI. Read live, never copied into a year"),
  answerCards: z
    .literal(false)
    .optional()
    .describe("Set where paper cards aren't offered. A teacher counts hands there"),
  childMissing: z
    .array(
      z.strictObject({ name: z.string().min(1), phone: z.string().min(1), source: sourceSchema }),
    )
    .optional()
    .describe("Whom the country says to call when nobody can find a child, the first one first"),
  code: z.string().regex(/^(?:default|[A-Z]{2}(?:-[A-Z0-9]{1,3})?)$/u),
  diary: diarySchema.optional().describe("What a class diary has beyond what everyone's has"),
  help: z
    .array(
      z.strictObject({
        allDay: z.boolean(),
        name: z.string().min(1),
        phone: z.string().min(1),
        source: sourceSchema,
      }),
    )
    .optional(),
  keeps: z
    .partialRecord(z.enum(KEPT), keepSchema)
    .optional()
    .describe(
      "How long each kind stays: work after its school year ends, notes and what they know after the student leaves, the rest after it's written. Read live, never copied into a year",
    ),
  name: z.string().optional().describe("Only for a region: Intl names countries"),
  parent: z.string().nullable(),
  privacy: z
    .strictObject({ source: sourceSchema })
    .optional()
    .describe("Set once this place's privacy rules were read. Without it, no student records"),
  readingPace: z
    .array(readingPaceSchema)
    .optional()
    .describe("How fast most students here read aloud. Only from a published, large sample"),
  timeZone: z.string().optional(),
  words: placeWordsSchema.optional(),
});
export type PlaceFile = z.input<typeof placeFileSchema>;
export type ParsedPlaceFile = z.infer<typeof placeFileSchema>;
