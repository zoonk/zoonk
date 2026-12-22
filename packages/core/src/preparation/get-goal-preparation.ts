import "server-only";
import { type WrittenProjection } from "../exams/scoring/written-points-contract";
import { type SkillStateCounts } from "../learner/mastery-state";
import { loadGoalPreparation } from "./_utils/load-goal-preparation";
import { type AreaPreparation } from "./area-preparation";
import { type EstimatedScore } from "./estimated-score";
import { type PreparationComponents, type PreparationStage } from "./preparation-math";
import { type SectionPreparation } from "./section-preparation";

/** `value` and every part run from 0 to 1. */
type GoalPreparation = {
  areas: Omit<AreaPreparation, "weekGain">[];
  components: PreparationComponents;
  estimatedScore: EstimatedScore | null;
  /** False when the goal prepares only part of its exam, so no number of mocks brings an estimate. */
  estimatesScore?: boolean;
  writtenProjection?: WrittenProjection;
  goalId: string;
  sections: SectionPreparation[];
  skills: SkillStateCounts;
  stage: PreparationStage;
  value: number;
  weakestAreaId: string | null;
};

export type PathGoalPreparationResult =
  | { preparation: GoalPreparation; status: "ready" }
  | { status: "notFound" | "unauthorized" };

export async function getPathGoalPreparation(goalId: string): Promise<PathGoalPreparationResult> {
  "use cache: private";

  return loadGoalPreparation({ goalId });
}
