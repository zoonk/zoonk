import { createFixedScore } from "@/lib/score";
import { type TaskScorer } from "@/lib/types";
import { type ImageCheckVerdict } from "@zoonk/ai/tasks/images/image-check";

const CORRECT_SCORE = 10;
const WRONG_SCORE = 6;

function toLabel(passed: boolean | undefined): string {
  return passed ? "pass" : "fail";
}

/** Whether the check passed a right picture or map, and stopped a wrong one. */
export const scorePictureCheck: TaskScorer<{ passed: boolean }> = ({ output, testCase }) => {
  const { passed, problems } = JSON.parse(output) as Pick<ImageCheckVerdict, "passed" | "problems">;

  const classification = {
    expected: toLabel(testCase.expected?.passed),
    predicted: toLabel(passed),
  };

  return {
    ...createFixedScore({
      conclusion: `Expected ${classification.expected}; got ${classification.predicted}. ${problems.join(" ")}`,
      score: classification.expected === classification.predicted ? CORRECT_SCORE : WRONG_SCORE,
    }),
    classification,
  };
};
