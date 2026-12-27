import { z } from "zod";
import {
  examEndShape,
  examQuestionSchema,
  lessonStartShape,
} from "../drawn-lesson/drawn-lesson-schema";

/** Pictures side by side with what each one is, for a screen a tool can't show. */
const rowsSchema = z.array(z.object({ does: z.string(), icon: z.string(), name: z.string() }));

const answersSchema = examQuestionSchema.shape.answers;

const toldSchema = z.object({ rows: rowsSchema.optional(), text: z.string(), title: z.string() });

const caseSchema = toldSchema.extend({
  after: z.string().optional(),
  /** A drawing made for it, on a lesson about drawing. */
  picture: z.object({ alt: z.string(), prompt: z.string() }).optional(),
  /** What the tool does by itself, in the shape its core template reads. */
  shows: z.record(z.string(), z.unknown()).optional(),
  word: z.string().optional(),
});

const practiceSchema = z.object({
  answers: answersSchema.optional(),
  ask: z.string(),
  /** The tool's own, in the shape its core template reads. */
  fields: z.record(z.string(), z.unknown()),
  hints: z.array(z.string()).min(2),
  number: z.record(z.string(), z.unknown()).optional(),
  text: z.string().min(1),
  title: z.string().optional(),
  why: z.string(),
});

/** What the writer returns: a whole lesson practiced on one tool, or on questions when it has none. */
export const toolLessonSchema = z.object({
  ...lessonStartShape,
  ...examEndShape,
  cases: z.array(caseSchema).min(1),
  first: z.array(toldSchema).default([]),
  map: z.object({ what: z.string() }),
  practice: z.array(practiceSchema).default([]),
  question: examQuestionSchema.optional(),
  /** Every example and try of a query lesson runs on the same ones. */
  tables: z.array(z.record(z.string(), z.unknown())).optional(),
  tries: z.array(examQuestionSchema).default([]),
});

export type ToolLesson = z.infer<typeof toolLessonSchema>;
export type ToolCase = ToolLesson["cases"][number];
export type ToolTry = ToolLesson["practice"][number];
