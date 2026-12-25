/** What a practice answer saves beside the answer itself, which reading the answer back leaves out. */
export const PRACTICE_ANSWER_KEYS = [
  "practiceBlockId",
  "practiceFeedback",
  "practiceMistakeId",
  "practiceRuleId",
  "practiceShowing",
] as const;

export type PracticeAnswerKey = (typeof PRACTICE_ANSWER_KEYS)[number];
