import { scoreDrops } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { type ItemSolution, solveItems } from "@zoonk/ai/tasks/items/solve-items";
import { findKeyMismatch } from "@zoonk/core/library/items/key-mismatch";
import { type SolveItemsExpected, type SolveItemsInput, TEST_CASES } from "./test-cases";

type SolveItemsOutput = { solutions: (ItemSolution | null)[] };

const scoreSolveItems: TaskScorer<SolveItemsExpected> = ({ output, testCase }) => {
  const { expected } = testCase;
  const { items } = testCase.userInput as SolveItemsInput;

  if (!expected) {
    throw new Error(`Test case ${testCase.id} needs expected values.`);
  }

  const { solutions } = JSON.parse(output) as SolveItemsOutput;

  return scoreDrops({
    flawed: "wrong keys",
    good: "right items",
    verdicts: items.map((item, index) => {
      const number = index + 1;
      const shouldDrop = expected.drop.includes(number);

      return {
        name: shouldDrop ? `the wrong key of item ${number}` : `right item ${number}`,
        reason: findKeyMismatch({ item, solution: solutions[index] ?? null }),
        shouldDrop,
      };
    }),
  });
};

export const solveItemsTask: Task<SolveItemsInput, SolveItemsOutput, SolveItemsExpected> = {
  description:
    "Solve multiple-choice and true/false items without their keys, so code drops each item whose key the solve doesn't reproduce: catch wrong keys, items with no right option and true/false keys a board would mark the other way, and keep hard right items",
  generate: solveItems,
  id: "solve-items",
  name: "Solve items (key check)",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code drops items whose key the blind solve doesn't reproduce",
    reason: "A missed wrong key reaches every learner",
    waits: "Prepared ahead in a workflow, before a learner needs it",
  },
  score: scoreSolveItems,
  testCases: TEST_CASES,
};
