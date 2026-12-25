import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { readPracticeScreens } from "@zoonk/ai/tasks/quality/read-practice-screens";
import {
  type ReadPracticeScreensExpected,
  type ReadPracticeScreensInput,
  TEST_CASES,
} from "./test-cases";

type Reading = Awaited<ReturnType<typeof readPracticeScreens>>["data"];

const MIN_SCORE = 6;
const SCORE_RANGE = 4;

/** A screen goes to the fixer when its reader presses another answer or says something is missing. */
function isFlagged({
  key,
  verdict,
}: {
  key: string[];
  verdict: Reading["screens"][number] | undefined;
}): boolean {
  return Boolean(verdict?.missing) || verdict?.picked.join(" ") !== key.join(" ");
}

const scoreReading: TaskScorer<ReadPracticeScreensExpected> = ({ output, testCase }) => {
  const { screens } = JSON.parse(output) as Reading;
  const expected = testCase.expected ?? [];

  const problems = expected.flatMap(({ isUnclear, key }, index) => {
    const flagged = isFlagged({ key, verdict: screens.find((item) => item.screen === index + 1) });

    if (flagged === isUnclear) {
      return [];
    }

    return [`Screen ${index + 1}: ${isUnclear ? "missed the fault" : "flagged a clear screen"}.`];
  });

  return createFixedScore({
    conclusion: problems.join(" ") || "None",
    score: MIN_SCORE + SCORE_RANGE * (1 - problems.length / expected.length),
  });
};

export const readPracticeScreensTask: Task<
  ReadPracticeScreensInput,
  Reading,
  ReadPracticeScreensExpected
> = {
  description:
    "Answer each screen of a lesson's practice seeing only that screen, to find the ones a learner couldn't answer",
  generate: readPracticeScreens,
  id: "read-practice-screens",
  name: "Read practice screens",
  priorities: {
    distribution: "shared",
    first: "cost",
    reads: "The lesson's fixer reads what each unclear screen lacks",
    reason:
      "It runs once on every lesson with a practice, and the fixer and the reviewer both judge what it finds",
    waits: "With the lesson's wait",
  },
  score: scoreReading,
  testCases: TEST_CASES,
};
