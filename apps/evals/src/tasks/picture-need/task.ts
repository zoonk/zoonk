import { createBooleanEvaluation, createBooleanScorer } from "@/lib/evaluation-routes";
import { type Task } from "@/lib/types";
import { pictureNeedClassifier } from "@zoonk/ai/tasks/lesson-spec/picture-need";
import { type PictureNeedExpected, type PictureNeedInput, TEST_CASES } from "./test-cases";

type PictureNeedOutput = { teaches: boolean };

const route = createBooleanEvaluation({
  classifier: pictureNeedClassifier,
  toOutput: (teaches): PictureNeedOutput => ({ teaches }),
});

const scorePictureNeed = createBooleanScorer({
  field: "teaches",
  labels: { no: "decorative", yes: "teaches" },
});

export const pictureNeedTask: Task<PictureNeedInput, PictureNeedOutput, PictureNeedExpected> = {
  description:
    "Decide whether a picture a lesson plan asked for teaches (the learner would otherwise have to imagine it) or only decorates, so decorative ones are dropped before they're drawn",
  evaluate: route,
  generate: route,
  id: "picture-need",
  name: "Picture need",
  priorities: {
    distribution: "shared",
    first: "cost",
    reads: "Code decides whether a lesson picture is worth drawing",
    reason: "Code checks the answer; the cheapest that scored best",
    waits: "Prepared ahead in a workflow, before a learner needs it",
  },
  score: scorePictureNeed,
  testCases: TEST_CASES,
};
