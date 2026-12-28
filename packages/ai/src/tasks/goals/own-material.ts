import "server-only";
import { decideBoolean } from "../../evaluate/decisions";
import { type EvaluationRunDetails, evaluateQuestions } from "../../evaluate/evaluate-questions";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import instructions from "./own-material.prompt.md";

/**
 * In its eval, Jev 1.16.0 and Flash Lite got every goal right, Jev faster and for far less. Luna
 * offered to add notes the learner only wants to file away, and Decider Flash V1.3 missed more.
 */
const EVALUATION_MODEL = "typesafe-ai/jev-1.16.0";
const FALLBACK_EVALUATION_MODEL = "google/gemini-3.5-flash-lite";

const OWN_MATERIAL_AT = 0.5;

export const ownMaterialClassifier = {
  question: {
    criteria: {
      false: "No study material of their own is named, or the word means something else.",
      true: "The learner has notes, slides, a textbook or other material they want to study from.",
    },
    instructions,
    type: "boolean",
  } as const,
  threshold: OWN_MATERIAL_AT,
  toInput: ({ goal }: { goal: string }) => ({ USER_INPUT: goal }),
};

/** Asked beside `understand-goal`, never inside it: a wording edit there moves goals it isn't about. */
export async function namesOwnMaterial({
  analytics,
  goal,
}: {
  analytics?: AiGenerationContext;
  goal: string;
}): Promise<EvaluationRunDetails & { ownMaterial: boolean }> {
  const { answers, ...run } = await evaluateQuestions({
    analytics,
    fallbackModel: FALLBACK_EVALUATION_MODEL,
    input: ownMaterialClassifier.toInput({ goal }),
    model: EVALUATION_MODEL,
    questions: { ownMaterial: ownMaterialClassifier.question },
    task: "own-material",
  });

  const { probability } = answers.ownMaterial;
  return { ...run, ownMaterial: decideBoolean({ probability, threshold: OWN_MATERIAL_AT }) };
}
