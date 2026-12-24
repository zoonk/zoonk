import { QUESTION_GAPS } from "@zoonk/ai/tasks/schools/school-query-words";
import { z } from "zod";
import { creditSchema, itemWaitSchema } from "../library/library-contract";
import { planListSchema } from "../teaching/get-plan-list";
import { type Period } from "./query-period";
import { type QuestionFacts } from "./question-facts";
import { type SchoolQuery, schoolQuerySchema } from "./school-query";

const partSchema = z.object({
  /** The same a term ago, or in the days before. Null when there's nothing to compare with. */
  before: z.number().nullable(),
  key: z.string(),
  /** Null for a day or a month, which each language says its own way, and for the whole of it. */
  name: z.string().nullable(),
  /** Null for a handful of students, whose number would be a child's. */
  value: z.number().nullable(),
});

/** How a number changed, for whoever asked if it did. Our code works it out, so every app says the same. */
const changeSchema = z
  .discriminatedUnion("is", [
    z.object({ before: z.number(), is: z.enum(["fell", "rose"]), value: z.number() }),
    /** Within a point the whole time. Both ends, since two bars may still show 92% and 93%. */
    z.object({ high: z.number(), is: z.literal("stayed"), low: z.number() }),
    /** It ended where it began, with `away` in between. */
    z.object({ away: z.number(), is: z.literal("cameBack"), value: z.number() }),
    /** How many of several went that way, when none may be named or none is ahead of the others. */
    z.object({ count: z.int(), is: z.literal("some"), of: z.int(), way: z.enum(["fell", "rose"]) }),
    z.object({ is: z.literal("tooFew") }),
  ])
  .meta({ id: "SchoolNumberChange" });

export type Change = z.output<typeof changeSchema>;

const periodSchema = z.object({ from: z.iso.date(), to: z.iso.date() });

const answerSchema = z.object({
  change: changeSchema.nullable(),
  /** What every part's `before` is from. */
  comparedWith: z
    .object({ period: periodSchema.nullable(), term: z.string().nullable() })
    .nullable(),
  is: z.literal("answer"),
  /** It was asked of a subject and is only known for the whole day, so there are no parts. */
  notBySubject: z.boolean(),
  parts: z.array(partSchema),
  period: periodSchema.nullable(),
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
  gap: z.enum([...QUESTION_GAPS, "subject", "when"]),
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
  /** What it was split by, when that isn't what was asked: a change over a year is told by month. */
  by?: SchoolQuery["by"];
  change?: Change | null;
  comparedWith?: Period | null;
  notBySubject?: boolean;
  period?: Period | null;
  termKey?: string | null;
};
