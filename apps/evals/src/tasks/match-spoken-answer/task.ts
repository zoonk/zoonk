import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type MatchSpokenAnswerParams,
  type MatchSpokenAnswerSchema,
  matchSpokenAnswer,
} from "@zoonk/ai/tasks/schools/match-spoken-answer";
import { TEST_CASES } from "./test-cases";

/** Null when they didn't clearly say one, so the office listens instead. */
export type MatchSpokenAnswerExpected = { choice: string | null };

const RIGHT = 10;
const PARTLY = 5;
const WRONG = 1;

const score: TaskScorer<MatchSpokenAnswerExpected> = ({ output, testCase }) => {
  const { choice } = JSON.parse(output) as MatchSpokenAnswerSchema;
  const expected = testCase.expected?.choice ?? null;

  if (choice === expected) {
    return createFixedScore({ conclusion: "What they said.", score: RIGHT });
  }

  // Not sure costs the office a minute. A wrong one says a child is where they aren't.
  return choice === null
    ? createFixedScore({ conclusion: "Left a clear answer to the office.", score: PARTLY })
    : createFixedScore({ conclusion: `Heard ${choice}, not ${String(expected)}.`, score: WRONG });
};

export const matchSpokenAnswerTask: Task<
  MatchSpokenAnswerParams,
  MatchSpokenAnswerSchema,
  MatchSpokenAnswerExpected
> = {
  description: "Tell which answer a parent meant when they said it instead of tapping it",
  generate: matchSpokenAnswer,
  id: "match-spoken-answer",
  name: "Match spoken answer",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "The parent, who sees it before it's sent",
    reason: "A wrong answer about a missing child stops people from looking",
    waits: "The parent, holding the phone",
  },
  score,
  testCases: TEST_CASES,
};
