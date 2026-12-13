import { createChoiceEvaluation } from "@/lib/evaluation-routes";
import { type Task } from "@/lib/types";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import {
  type UnderstandGoalParams,
  goalRouteClassifier,
  understandGoal,
} from "@zoonk/ai/tasks/goals/understand-goal";
import { formatReadingMaterial } from "@zoonk/core/view-models/onboarding/reading-material";
import { MATERIAL_TEST_CASES, type UnderstandGoalCaseInput } from "./material-cases";
import { PERSONA_TEST_CASES } from "./persona-cases";
import { type UnderstandGoalExpected, scoreUnderstandGoal } from "./scorer";
import { TEST_CASES } from "./test-cases";

/**
 * The first wait a new learner sees, after typing their goal. A second more is worth a reading that
 * gets their goal right: a wrong one shows on the next screen and asks again for what they typed.
 */
const UNDERSTAND_GOAL_LATENCY_BUDGET = { p50: 3, p95: 5 };

type CaseParams = Omit<UnderstandGoalParams, "material"> & UnderstandGoalCaseInput;

/**
 * The material as the run reads it: from the learner's files, within the same budget. Files with
 * nothing readable still carry the learner's choice.
 */
function readCaseMaterial({ material, ...params }: CaseParams): UnderstandGoalParams {
  if (!material) {
    return params;
  }

  const sources = material.sources.map((source, index) => ({
    contentHash: "",
    id: `source-${index + 1}`,
    mimeType: source.mimeType ?? "text/plain",
    text: source.text,
    title: source.title,
  }));

  const overview = formatReadingMaterial({ sources });
  return { ...params, material: { intent: material.intent, overview } };
}

const evaluateRoute = createChoiceEvaluation({
  classifier: goalRouteClassifier,
  toOutput: (route) => ({ route }),
});

export const understandGoalTask: Task<CaseParams, unknown, UnderstandGoalExpected> = {
  description:
    "Read a goal typed in the learner's own words, with any material they attached: its route and every onboarding answer it already gives",
  evaluate: (params) => evaluateRoute({ ...readCaseMaterial(params), model: params.model }),
  evaluationLabel: "route",
  generate: (params) =>
    understandGoal({
      ...readCaseMaterial(params),
      serviceTier: chooseServiceTier({ wait: "learner" }),
    }),
  id: "understand-goal",
  latencyBudget: UNDERSTAND_GOAL_LATENCY_BUDGET,
  name: "Understand goal",
  priorities: {
    distribution: "private",
    first: "latency",
    reads: "Code and the learner: the typed goal becomes its kind and details",
    reason:
      "The first wait a new learner sees: within its budget, the reading that gets the goal right",
    waits: "A learner waits: the first wait a new learner sees",
  },
  score: scoreUnderstandGoal,
  testCases: [...TEST_CASES, ...PERSONA_TEST_CASES, ...MATERIAL_TEST_CASES],
};
