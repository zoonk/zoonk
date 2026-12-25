import { scoreDrops } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { type RecallOverlap, checkRecallOverlap } from "@zoonk/ai/tasks/items/check-recall-overlap";
import {
  type CheckRecallOverlapExpected,
  type CheckRecallOverlapInput,
  TEST_CASES,
} from "./test-cases";

type CheckRecallOverlapOutput = { repeats: RecallOverlap[] };

const scoreCheckRecallOverlap: TaskScorer<CheckRecallOverlapExpected> = ({ output, testCase }) => {
  const expected = testCase.expected?.repeats;

  if (!expected) {
    throw new Error(`Test case ${testCase.id} needs expected repeats.`);
  }

  const { repeats } = JSON.parse(output) as CheckRecallOverlapOutput;

  return scoreDrops({
    flawed: "repeats",
    good: "new questions",
    verdicts: expected.map((earlier, index) => ({
      name:
        earlier === null
          ? `new candidate ${index + 1}`
          : `candidate ${index + 1}, which repeats earlier ${earlier}`,
      reason: repeats.find((entry) => entry.candidate === index)?.reason ?? null,
      shouldDrop: earlier !== null,
    })),
  });
};

export const checkRecallOverlapTask: Task<
  CheckRecallOverlapInput,
  CheckRecallOverlapOutput,
  CheckRecallOverlapExpected
> = {
  description:
    "Find new mock questions a learner could answer by remembering an earlier one (the same statement or case reworded, negated or renamed), while the same rule asked in a case of its own stays new",
  generate: checkRecallOverlap,
  id: "check-recall-overlap",
  name: "Check recall overlap",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "The mock writer drops familiar questions",
    reason: "A repeated case can inflate a mock score",
    waits: "The mock is being prepared for a learner",
  },
  score: scoreCheckRecallOverlap,
  testCases: TEST_CASES,
};
