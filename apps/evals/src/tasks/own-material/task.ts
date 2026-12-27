import { createBooleanEvaluation, createBooleanScorer } from "@/lib/evaluation-routes";
import { type Task } from "@/lib/types";
import { ownMaterialClassifier } from "@zoonk/ai/tasks/goals/own-material";
import { type OwnMaterialExpected, type OwnMaterialInput, TEST_CASES } from "./test-cases";

type OwnMaterialOutput = { ownMaterial: boolean };

const route = createBooleanEvaluation({
  classifier: ownMaterialClassifier,
  toOutput: (ownMaterial): OwnMaterialOutput => ({ ownMaterial }),
});

const scoreOwnMaterial = createBooleanScorer({
  field: "ownMaterial",
  labels: { no: "none", yes: "own material" },
});

export const ownMaterialTask: Task<OwnMaterialInput, OwnMaterialOutput, OwnMaterialExpected> = {
  description: "Decide whether a typed goal says the learner has material of their own to study",
  evaluate: route,
  generate: route,
  id: "own-material",
  name: "Own material",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "Code offers to add the material before the plan is built",
    reason:
      "A miss plans a generic course instead of their notes; a false yes adds a question to skip",
    waits: "A learner waits: it runs beside the first reading of their goal",
  },
  score: scoreOwnMaterial,
  testCases: TEST_CASES,
};
