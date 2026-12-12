import { type OwedFollowUp } from "@zoonk/core/follow-ups/follow-up-contract";
import { isResearchedGoalKind } from "@zoonk/core/goals/goal-research";
import { startOnce } from "../_shared/run-token";
import { endFollowUpStep } from "../follow-ups/steps/follow-up-steps";
import { getGoalResearchToken, researchWorkflow } from "../research/research-workflow";
import { type GoalGeneration, startGoalRun } from "./start-goal-run";
import { loadPreparationStep, recordInitialResearchStep } from "./steps/goal-preparation-steps";
import { recordGoalRunStep } from "./steps/record-goal-run-step";

type Delivery = Pick<OwedFollowUp, "id" | "revision">;

type Preparation = NonNullable<Awaited<ReturnType<typeof loadPreparationStep>>>;

async function prepareResearch(goalId: string, current: Preparation, resume: boolean) {
  const { generationId, kind, owed } = current;
  const needsResearch = owed?.research ?? (resume && !generationId && isResearchedGoalKind(kind));

  const researchId =
    current.researchId ??
    (needsResearch
      ? await startOnce(researchWorkflow, [{ goalId }], getGoalResearchToken(goalId))
      : null);

  if (researchId && !current.researchId) {
    await recordInitialResearchStep({ goalId, researchId });
  }

  return researchId;
}

/** Both the immediate reply and the durable delivery follow the runs already saved. */
export async function prepareNewGoal({
  delivery,
  goalId,
  onResearch,
  resume = false,
}: {
  delivery?: Delivery;
  goalId: string;
  onResearch?: (researchId: string) => void;
  resume?: boolean;
}) {
  const current = await loadPreparationStep(goalId);

  if (!current) {
    return null;
  }

  const { owed } = current;

  if (delivery && (delivery.id !== owed?.id || delivery.revision !== owed.revision)) {
    return null;
  }

  const researchId = await prepareResearch(goalId, current, resume);

  if (researchId) {
    onResearch?.(researchId);
  }

  const generation = await prepareGeneration({ current, goalId, researchId, resume });

  if (owed && !delivery) {
    await endFollowUpStep({ id: owed.id, revision: owed.revision });
  }

  return generation;
}

async function prepareGeneration({
  current: { generationId, kind, owed },
  goalId,
  researchId,
  resume,
}: {
  current: Preparation;
  goalId: string;
  researchId: string | null;
  resume: boolean;
}): Promise<GoalGeneration | null> {
  if (generationId) {
    return { generationId, goalId, kind: kind === "explain" ? "explanation" : "curriculum" };
  }

  if (!owed && !resume) {
    return null;
  }

  const generation = await startGoalRun({
    goal: { id: goalId, kind },
    platform: owed?.platform ?? null,
    researchId,
  });

  await recordGoalRunStep({
    clearFailure: false,
    expectedGenerationId: null,
    generationId: generation.generationId,
    goalId,
  });

  return generation;
}
