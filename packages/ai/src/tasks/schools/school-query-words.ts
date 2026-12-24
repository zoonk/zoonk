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

/** What only a reader can tell a question left out. Code sees for itself that a subject or a day is missing. */
export const QUESTION_GAPS = ["kind", "where"] as const;
export type QuestionGap = (typeof QUESTION_GAPS)[number];

export const QUESTION_REFUSALS = ["future", "other", "person", "private"] as const;
