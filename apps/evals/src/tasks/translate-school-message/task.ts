import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type TranslateSchoolMessageParams,
  type TranslateSchoolMessageSchema,
  translateSchoolMessage,
} from "@zoonk/ai/tasks/schools/translate-school-message";
import { TEST_CASES } from "./test-cases";

export type TranslateSchoolMessageExpected = {
  /** Dates, times and amounts, which have to come through as they are. */
  keeps: string[];
  /** What a wrong or half-done translation says. */
  never: RegExp[];
};

const PLACEHOLDER = /⟦\d+⟧/gu;
const RIGHT = 10;
const WRONG = 1;

const listNames = (text: string) => [...new Set(text.match(PLACEHOLDER))].toSorted().join(" ");

/** What code can tell of a translation: nobody's name, date or answer was lost. How it reads is a person's to judge. */
const score: TaskScorer<TranslateSchoolMessageExpected> = ({ output, testCase }) => {
  const { options, words } = JSON.parse(output) as TranslateSchoolMessageSchema;
  const asked = testCase.userInput as TranslateSchoolMessageParams;
  const { keeps = [], never = [] } = testCase.expected ?? {};

  const problems = [
    ...(listNames(words) === listNames(asked.words) ? [] : ["a name"]),
    ...(options.length === asked.options.length ? [] : ["an answer"]),
    ...keeps.filter((kept) => !words.includes(kept)),
    ...never.flatMap((pattern) => pattern.exec(words)?.[0] ?? []),
  ];

  return problems.length === 0
    ? createFixedScore({ conclusion: "Everything it says came through.", score: RIGHT })
    : createFixedScore({ conclusion: `Lost or added: ${problems.join(", ")}.`, score: WRONG });
};

export const translateSchoolMessageTask: Task<
  TranslateSchoolMessageParams,
  TranslateSchoolMessageSchema,
  TranslateSchoolMessageExpected
> = {
  description: "Put a message between a school and a family in the reader's language",
  generate: translateSchoolMessage,
  id: "translate-school-message",
  name: "Translate school message",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "A family about their child, or the teacher they answered",
    reason: "A date or a no that changes on the way sends a child to the wrong place",
    waits: "The family, a moment more before the message arrives",
  },
  score,
  testCases: TEST_CASES,
};
