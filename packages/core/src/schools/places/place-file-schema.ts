import { z } from "zod";
import { NOT_IN_CLASS } from "./attendance";
import { officialExamSchema } from "./official-exam-schema";
import {
  AI_HELP,
  attendanceSchema,
  levelScaleSchema,
  localizedSchema,
  reach,
  schoolChangesSchema,
} from "./place-schema";
import { placeWordsSchema } from "./place-words-schema";
import { signingSchema } from "./signing-schema";
import { sourceSchema } from "./source-schema";
import { earlyWritingSchema } from "./writing-stages-schema";

const paceSchema = z.tuple([z.int().positive(), z.int().positive()]);

/** The middle half of the students, in words read right a minute, by the part of the year it is. */
const readingPaceSchema = z.strictObject({
  end: paceSchema,
  for: z.array(z.string().min(1)).min(1),
  language: z.string().min(2),
  middle: paceSchema,
  source: sourceSchema,
  start: paceSchema.optional(),
});

/** What a school keeps, in the kinds its page about students' data lists. */
export const KEPT = ["records", "work", "notes", "messages", "history"] as const;
export type Kept = (typeof KEPT)[number];

export const skillReportsSchema = z.strictObject({
  for: z.array(z.string().min(1)).min(1),
  levels: levelScaleSchema.shape.levels,
  pass: z
    .string()
    .min(1)
    .describe("The lowest that's enough, for a school that goes back to grades"),
  source: sourceSchema,
});

const habitLevelsSchema = z.strictObject({
  levels: levelScaleSchema.shape.levels,
  source: sourceSchema,
});

export const diarySchema = z.strictObject({
  certifies: localizedSchema.optional().describe("What the law has whoever signs it state"),
  here: z.array(z.string().min(1)).min(1).describe("Someone who was there, by the day's session"),
  signs: z.array(z.enum(["teacher", "principal"])).min(1),
  source: sourceSchema.optional(),
});

/** Under it a law about children asks for a parent or a school, in every country we read. */
const YOUNGEST_ALONE = 13;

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
    .array(
      z.strictObject({
        ...reach,
        listens: z
          .enum(AI_HELP)
          .optional()
          .describe(
            "The most it may listen to a student say a text or a line and compare it, where the place's rule on that is another. Missing: as `most`",
          ),
        most: z.enum(AI_HELP),
      }),
    )
    .optional()
    .describe("The most help a student may get from AI. Read live, never copied into a year"),
  answerCards: z
    .literal(false)
    .optional()
    .describe("Set where paper cards aren't offered. A teacher counts hands there"),
  attendance: attendanceSchema
    .refine(({ codes }) => codes.every(({ short }) => short !== NOT_IN_CLASS), {
      error: `${NOT_IN_CLASS} is for somebody who isn't in the class. Give the code a letter of its own`,
    })
    .optional(),
  childMissing: z
    .array(
      z.strictObject({ name: z.string().min(1), phone: z.string().min(1), source: sourceSchema }),
    )
    .optional()
    .describe("Whom the country says to call when nobody can find a child, the first one first"),
  code: z.string().regex(/^(?:default|[A-Z]{2}(?:-[A-Z0-9]{1,3})?)$/u),
  diary: diarySchema.optional().describe("What a class diary has beyond what everyone's has"),
  earlyWriting: earlyWritingSchema
    .partial()
    .optional()
    .describe(
      "How children come to write. A place with stages of its own gives its lists, and any place names its subject. Read live, and copied into each check",
    ),
  exams: z
    .array(officialExamSchema)
    .optional()
    .describe(
      "Official exams its students sit, by the grades that sit them. Added to the parent's, by key",
    ),
  habitLevels: habitLevelsSchema
    .optional()
    .describe("Levels to start from, for a school that turns habits of work on"),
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
    .strictObject({
      source: sourceSchema,
      teacherAlone: z
        .strictObject({ from: z.int().min(YOUNGEST_ALONE), source: sourceSchema })
        .optional()
        .describe(
          "From what age a student may be let in by a teacher alone, once our team approved that teacher. Set only where the law clearly allows it with no parent and no school. A university needs none. Read live, and without it nobody asks",
        ),
    })
    .optional()
    .describe("Set once this place's privacy rules were read. Without it, no student records"),
  readingPace: z
    .array(readingPaceSchema)
    .optional()
    .describe("How fast most students here read aloud. Only from a published, large sample"),
  signing: signingSchema.optional(),
  skillReports: skillReportsSchema
    .optional()
    .describe(
      "Where reports by skill are the custom, with levels to start from. A school picks them",
    ),
  timeZone: z.string().optional(),
  words: placeWordsSchema.optional(),
});
export type PlaceFile = z.input<typeof placeFileSchema>;
export type ParsedPlaceFile = z.infer<typeof placeFileSchema>;
