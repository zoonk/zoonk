/** What a question about a school may be about. Code answers each of these. */
export const SCHOOL_QUERY_KINDS = [
  "attendance",
  "away",
  "familiesWaiting",
  "grades",
  "nextFree",
  "plans",
  "questionsRight",
  "students",
  "topic",
  "unexplained",
] as const;

export type SchoolQueryKind = (typeof SCHOOL_QUERY_KINDS)[number];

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
export const QUESTION_GAPS = ["kind", "subject", "when", "where"] as const;
export type QuestionGap = (typeof QUESTION_GAPS)[number];

export const QUESTION_REFUSALS = ["future", "other", "person", "private"] as const;
