import { z } from "zod";
import {
  examEndShape,
  examQuestionSchema,
  lessonStartShape,
  saidSchema,
} from "../drawn-lesson/drawn-lesson-schema";

/** Pictures side by side with what each one is, for a screen a tool can't show. */
const rowsSchema = z.array(z.object({ does: saidSchema, icon: saidSchema, name: saidSchema }));

const answersSchema = examQuestionSchema.shape.answers;

const toldSchema = z.object({ rows: rowsSchema.optional(), text: saidSchema, title: saidSchema });

const caseSchema = toldSchema.extend({
  after: z.string().optional(),
  /** A drawing made for it, on a lesson about drawing. */
  picture: z.object({ alt: saidSchema, prompt: saidSchema }).optional(),
  /** What the tool does by itself, in the shape its core template reads. */
  shows: z.record(z.string(), z.unknown()).optional(),
  word: z.string().optional(),
});

const practiceSchema = z.object({
  answers: answersSchema.optional(),
  ask: saidSchema,
  /** The tool's own, in the shape its core template reads. */
  fields: z.record(z.string(), z.unknown()),
  hints: z.array(saidSchema).min(2),
  number: z.record(z.string(), z.unknown()).optional(),
  text: saidSchema,
  title: z.string().optional(),
  why: saidSchema,
});

/** What the writer returns: a whole lesson practiced on one tool, or on questions when it has none. */
export const toolLessonSchema = z.object({
  ...lessonStartShape,
  ...examEndShape,
  cases: z.array(caseSchema).min(1),
  first: z.array(toldSchema).default([]),
  map: z.object({ what: saidSchema }),
  practice: z.array(practiceSchema).default([]),
  question: examQuestionSchema.optional(),
  /** Every example and try of a query lesson runs on the same ones. */
  tables: z.array(z.record(z.string(), z.unknown())).optional(),
  tries: z.array(examQuestionSchema).default([]),
});

export type ToolLesson = z.infer<typeof toolLessonSchema>;
export type ToolCase = ToolLesson["cases"][number];
export type ToolTry = ToolLesson["practice"][number];
