import { readDatasetImage } from "@/lib/image-files";
import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { type Reasoning, taskServiceTier } from "@zoonk/ai/provider-options";
import { type ImageCheckVerdict, checkLessonImage } from "@zoonk/ai/tasks/images/image-check";
import { checkImageByDecision } from "./decision";
import { type ImageCheckCaseInput, type ImageCheckExpected, TEST_CASES } from "./test-cases";

const TASK_ID = "image-check";
const CORRECT_SCORE = 10;
const WRONG_SCORE = 6;

function toLabel(passed: boolean | undefined): string {
  return passed ? "pass" : "fail";
}

const scoreImageCheck: TaskScorer<ImageCheckExpected> = ({ output, testCase }) => {
  const { passed, problems } = JSON.parse(output) as ImageCheckVerdict;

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

async function generate({
  alt,
  imageFile,
  language,
  model,
  reasoning,
  scene,
  useFallback,
}: ImageCheckCaseInput & { model: string; reasoning?: Reasoning; useFallback?: boolean }) {
  const data = await readDatasetImage({ fileName: imageFile, taskId: TASK_ID });
  const image = { data, mediaType: "image/webp" };

  return checkLessonImage({
    alt,
    image,
    language,
    model,
    reasoning,
    scene,
    serviceTier: taskServiceTier(TASK_ID),
    useFallback,
  });
}

export const imageCheckTask: Task<ImageCheckCaseInput, ImageCheckVerdict, ImageCheckExpected> = {
  description:
    "Decide whether a generated lesson image shows its scene, is on style and has correct text",
  evaluate: checkImageByDecision,
  generate,
  id: TASK_ID,
  name: "Image check",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code decides whether a picture is usable or redrawn",
    reason: "A wrong picture that passes teaches something false, and a check costs under a cent",
    waits: "Nobody, but a wrong picture stays on its screen until the check ends",
  },
  score: scoreImageCheck,
  testCases: TEST_CASES,
};
