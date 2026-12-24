import { z } from "zod";
import { type Period } from "./query-period";
import { type QuestionFacts } from "./question-facts";
import { type SchoolQuery, schoolQuerySchema } from "./school-query";

const partSchema = z.object({
  /** The same a term ago. Null when there's nothing to compare with. */
  before: z.number().nullable(),
  key: z.string(),
  /** Null for a day or a month, which each language says its own way, and for the whole of it. */
  name: z.string().nullable(),
  /** Null for a handful of students, whose number would be a child's. */
  value: z.number().nullable(),
});

const answerSchema = z.object({
  is: z.literal("answer"),
  parts: z.array(partSchema),
  period: z.object({ from: z.iso.date(), to: z.iso.date() }).nullable(),
  /** The part it asked for, when there is one and it's nobody's in particular. */
  pointKey: z.string().nullable(),
  query: schoolQuerySchema,
  /** What it was cut to, such as a subject and a class. */
  scope: z.array(z.string()),
  term: z.string().nullable(),
  unit: z.enum(["count", "share"]),
});

const choiceSchema = z.object({
  key: z.string(),
  name: z.string().nullable(),
  query: schoolQuerySchema,
});

export const askBackSchema = z.object({
  choices: z.array(choiceSchema),
  gap: z.enum(["number", "subject", "when", "where"]),
  is: z.literal("askBack"),
});

export const queryAnswerSchema = z
  .discriminatedUnion("is", [answerSchema, askBackSchema])
  .meta({ id: "SchoolQueryAnswer" });

export type QueryAnswer = z.output<typeof queryAnswerSchema>;
export type NumbersAnswer = z.output<typeof answerSchema>;
export type AnswerPart = NumbersAnswer["parts"][number];

/** What every part of an answer is worked out from. */
export type QueryContext = {
  facts: QuestionFacts;
  query: SchoolQuery;
  say: (name: Record<string, string>) => string;
  schoolId: string;
};

export type Counted = Pick<NumbersAnswer, "parts" | "pointKey" | "unit"> & {
  period?: Period | null;
  termKey?: string | null;
};
