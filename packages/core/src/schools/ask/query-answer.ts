import { type QUESTION_GAPS } from "@zoonk/ai/tasks/schools/school-query-words";
import { type Credit, type ItemWait } from "../library/library-contract";
import { type PlanList } from "../teaching/get-plan-list";
import { type Period } from "./query-period";
import { type QuestionFacts } from "./question-facts";
import { type SchoolQuery } from "./school-query";

export type AnswerPart = {
  /** The same a term ago, or in the days before. Null when there's nothing to compare with. */
  before: number | null;
  key: string;
  /** Null for a day or a month, which each language says its own way, and for the whole of it. */
  name: string | null;
  /** Null for a handful of students, whose number would be a child's. */
  value: number | null;
};

/** How a number changed, for whoever asked if it did. */
export type Change =
  | { before: number; is: "fell" | "rose"; value: number }
  /** Within a point the whole time. Both ends, since two bars may still show 92% and 93%. */
  | { high: number; is: "stayed"; low: number }
  /** It ended where it began, with `away` in between. */
  | { away: number; is: "cameBack"; value: number }
  /** How many of several went that way, when none may be named or none is ahead of the others. */
  | { count: number; is: "some"; of: number; way: "fell" | "rose" }
  | { is: "tooFew" };

export type NumbersAnswer = {
  change: Change | null;
  /** What every part's `before` is from. */
  comparedWith: { period: Period | null; term: string | null } | null;
  is: "answer";
  /** It was asked of a subject and is only known for the whole day, so there are no parts. */
  notBySubject: boolean;
  parts: AnswerPart[];
  period: Period | null;
  /** The part it asked for, when there is one and it's nobody's in particular. */
  pointKey: string | null;
  query: SchoolQuery;
  /** What it was cut to, such as a subject and a class. */
  scope: string[];
  term: string | null;
  unit: "count" | "share";
};

export type AskBack = {
  choices: { key: string; name: string | null; query: SchoolQuery }[];
  gap: (typeof QUESTION_GAPS)[number] | "subject" | "when";
  is: "askBack";
};

/** What a class does next, or when it's next free. */
export type PlansAnswer = Pick<PlanList, "coming" | "free" | "suggested" | "today"> & {
  classNames: string[];
  is: "plans";
  query: SchoolQuery;
};

/** Official topics, each with how far its lesson plan is. */
export type TopicsAnswer = {
  is: "topics";
  items: {
    code: string | null;
    /** The line its license asks for where its words are shown. */
    credit: Credit | null;
    id: string;
    /** The class's subject it was looked at for. */
    subjectId: string | null;
    title: string;
    /** Null when there's a class to give. */
    wait: ItemWait | null;
  }[];
  query: SchoolQuery;
};

export type QueryAnswer = AskBack | NumbersAnswer | PlansAnswer | TopicsAnswer;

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
