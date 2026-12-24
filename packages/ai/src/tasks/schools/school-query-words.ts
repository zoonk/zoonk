/** What a question about a school may count, split by and look for. Code answers each of these. */
export const SCHOOL_NUMBERS = [
  "attendance",
  "away",
  "grades",
  "questionsRight",
  "students",
] as const;

export type SchoolNumber = (typeof SCHOOL_NUMBERS)[number];

export const SCHOOL_SPLITS = ["class", "day", "grade", "month", "subject", "whole"] as const;
export const SCHOOL_POINTS = ["fell", "highest", "lowest", "rose"] as const;

export const SCHOOL_TIMES = [
  "lastMonth",
  "lastWeek",
  "thisMonth",
  "thisWeek",
  "today",
  "year",
  "yesterday",
] as const;

/** The one thing a question left out. */
export const QUESTION_GAPS = ["number", "subject", "when", "where"] as const;
export type QuestionGap = (typeof QUESTION_GAPS)[number];

export const QUESTION_REFUSALS = ["future", "other", "person", "private"] as const;
export type QuestionRefusal = (typeof QUESTION_REFUSALS)[number];
