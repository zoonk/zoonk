import { type GoalUnderstanding } from "@zoonk/ai/tasks/goals/understand-goal";
import { type MaterialIntent } from "../onboarding-contract";

/**
 * The learner's choice wins; without one, the reading of their words says it. A test that names no
 * public exam is one on the material (with material the model names only public exams), and
 * learning is understanding it. A public exam the material only helps with keeps no intent.
 */
export function getMaterialIntent({
  chosen,
  sourceIds,
  understanding,
}: {
  chosen: MaterialIntent | null;
  sourceIds: readonly string[];
  understanding: GoalUnderstanding;
}): MaterialIntent | null {
  if (sourceIds.length === 0) {
    return null;
  }

  if (chosen || understanding.route !== "goals") {
    return chosen;
  }

  const [main] = understanding.goals;

  if (main?.kind === "exam") {
    return main.examName ? null : "exam";
  }

  return main?.kind === "learn" ? "understand" : null;
}
