import { z } from "zod";
import { diarySchema } from "../places/place-file-schema";
import { localizedSchema } from "../places/place-schema";
import { wordsSchema } from "../places/place-words-schema";

const studentRow = {
  /** With their number after it when somebody else has the very same one, and the list has no numbers. */
  name: z.string(),
  number: z.int().nullable(),
};

const monthSchema = z.object({
  /** Such as 2026-03. */
  month: z.string(),
  rows: z.array(
    z.object({
      ...studentRow,
      /** One for each time, in the same order. Empty where nobody recorded it, though they were in the class. */
      cells: z.array(z.string()),
      enrollmentId: z.string(),
      missed: z.int(),
    }),
  ),
  times: z.array(
    z.object({
      day: z.iso.date(),
      /** False while it has squares to fill in: nobody took it, or it left out somebody in the class. */
      isWhole: z.boolean(),
      /** Which time of its day it is, from 1. Null when it's the only one. */
      nth: z.int().nullable(),
    }),
  ),
});

const taughtSchema = z.object({
  /** Null for a day nobody wrote anything about. */
  classSubjectId: z.string().nullable(),
  day: z.iso.date(),
  isSkipped: z.boolean(),
  items: z.array(z.object({ code: z.string().nullable(), id: z.string(), title: z.string() })),
  slot: z.int(),
});

const marksSchema = z.object({
  classSubjectId: z.string(),
  columns: z.array(z.object({ title: z.string(), weight: z.number() })),
  /** In a grade with words and no marks. */
  comments: z.array(z.object({ name: z.string(), text: z.string() })),
  /** What each habit's letter stands for. */
  legend: z.array(z.object({ code: z.string(), label: z.string() })),
  rows: z.array(
    z.object({
      ...studentRow,
      cells: z.array(z.string()),
      /** Empty until the term is closed for them. */
      result: z.string(),
    }),
  ),
});

/** What one teacher hands in: a term of one subject, or of every subject taken with one attendance. */
const documentSchema = z
  .object({
    classSubjectIds: z.array(z.string()),
    id: z.string(),
    marks: z.array(marksSchema),
    months: z.array(monthSchema),
    taught: z.array(taughtSchema),
    teachers: z.array(z.string()),
    termKey: z.string(),
  })
  .meta({ id: "ClassDiaryDocument" });
export type DiaryDocument = z.output<typeof documentSchema>;

/** A class's diary as facts, never as a drawing. Every document of it prints by itself. */
export const diaryFactsSchema = z.object({
  asks: diarySchema.pick({ certifies: true, here: true, signs: true }),
  className: z.string(),
  codes: z.array(z.object({ label: localizedSchema, short: z.string() })),
  /** The lines the licenses of the official texts in it ask for. */
  credits: z.array(z.string()),
  crestUrl: z.string().nullable(),
  documents: z.array(documentSchema),
  gradeNames: z.array(localizedSchema),
  language: z.string(),
  languages: z.array(z.string()),
  place: z.string(),
  schoolName: z.string(),
  /** The ones this person may print. */
  subjects: z.array(z.object({ id: z.string(), key: z.string(), name: localizedSchema })),
  /** The ones that began. */
  terms: z.array(z.object({ key: z.string(), name: localizedSchema })),
  words: wordsSchema,
  yearName: z.string(),
});
export type DiaryFacts = z.output<typeof diaryFactsSchema>;
