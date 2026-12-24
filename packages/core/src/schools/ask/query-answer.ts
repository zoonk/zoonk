import { QUESTION_GAPS } from "@zoonk/ai/tasks/schools/school-query-words";
import { z } from "zod";
import { creditSchema, itemWaitSchema } from "../library/library-contract";
import { planListSchema } from "../teaching/get-plan-list";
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
  gap: z.enum(QUESTION_GAPS),
  is: z.literal("askBack"),
});

/** What a class does next, or when it's next free. */
const plansSchema = planListSchema
  .pick({ coming: true, free: true, suggested: true, today: true })
  .extend({ classNames: z.array(z.string()), is: z.literal("plans"), query: schoolQuerySchema });

/** Official topics, each with how far its lesson plan is. */
const topicsSchema = z.object({
  is: z.literal("topics"),
  items: z.array(
    z.object({
      code: z.string().nullable(),
      /** The line its license asks for where its words are shown. */
      credit: creditSchema.nullable(),
      id: z.string(),
      /** The class's subject it was looked at for. */
      subjectId: z.string().nullable(),
      title: z.string(),
      /** Null when there's a class to give. */
      wait: itemWaitSchema.nullable(),
    }),
  ),
  query: schoolQuerySchema,
});

export const queryAnswerSchema = z
  .discriminatedUnion("is", [answerSchema, askBackSchema, plansSchema, topicsSchema])
  .meta({ id: "SchoolQueryAnswer" });

export type QueryAnswer = z.output<typeof queryAnswerSchema>;
export type PlansAnswer = z.output<typeof plansSchema>;
export type TopicsAnswer = z.output<typeof topicsSchema>;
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
