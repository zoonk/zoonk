import "server-only";
import { classify } from "../../evaluate/classify";
import { type EvaluationRunDetails } from "../../evaluate/evaluate-questions";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import {
  type MemoryFactIntent,
  type MemoryReconcileAction,
  decideMemoryReconcile,
  getMemoryReconcileLabels,
} from "./memory-decisions";
import { type MemoryFactText, formatMemoryFact, formatMemoryFactList } from "./memory-facts";
import instructions from "./memory-reconcile.prompt.md";

/**
 * On 31 cases × 3 runs (17 Dec 2026), Jev 1.16.0 matched all 93 actions at $0.0206 per 1k; Jev,
 * Mammoth and Gemini Decision 2 each got 90, all three times replacing a fact that "graduated" should
 * sit beside, at $0.0416, $0.0738 and $0.0721. Decider V1.2 had kept an old fact beside the one replacing it (8 Nov 2026).
 */
const EVALUATION_MODEL = "typesafe-ai/jev-1.16.0";
const FALLBACK_EVALUATION_MODEL = "baseten/mammoth-1";

export type MemoryReconcileInput = {
  fact: MemoryFactText & { intent: MemoryFactIntent };
  /** In the order the labels number them. */
  existing: readonly MemoryFactText[];
};

/** Its labels depend on how many related facts there are, so the eval builds them the same way. */
export const memoryReconcileClassifier = {
  getLabels: ({ existing }: MemoryReconcileInput) => getMemoryReconcileLabels(existing.length),
  instructions,
  toInput: ({ existing, fact }: MemoryReconcileInput) => ({
    EXISTING_FACTS: formatMemoryFactList(existing),
    NEW_FACT: `${formatMemoryFact(fact)} (${fact.intent})`,
  }),
};

type MemoryReconcileRun = EvaluationRunDetails & {
  decision: MemoryReconcileAction;
  choice: string;
  probabilities?: Readonly<Record<string, number>>;
};

/**
 * "Wants Law" replaces "Wants Medicine" instead of sitting next to it. With no related facts there
 * is nothing to compare, so no model is called.
 */
export async function reconcileMemoryFact(
  input: MemoryReconcileInput & { analytics?: AiGenerationContext },
): Promise<MemoryReconcileRun | null> {
  if (input.existing.length === 0) {
    return null;
  }

  const result = await classify({
    analytics: input.analytics,
    fallbackModel: FALLBACK_EVALUATION_MODEL,
    input: memoryReconcileClassifier.toInput(input),
    instructions: memoryReconcileClassifier.instructions,
    labels: memoryReconcileClassifier.getLabels(input),
    model: EVALUATION_MODEL,
    task: "memory-reconcile",
  });

  const decision = decideMemoryReconcile({
    choice: result.choice,
    existingCount: input.existing.length,
    intent: input.fact.intent,
    probabilities: result.probabilities,
  });

  return { ...result, decision };
}
