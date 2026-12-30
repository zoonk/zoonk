import { type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";

type AdvisedPlan = Pick<
  PlanPathView,
  "areas" | "bases" | "examChoices" | "examDate" | "planId" | "steering"
>;

/**
 * What All stages' answers about its prerequisites (the recommendation, what a pick changes) are
 * worked out from. The plan's id is in it, since another goal's plan can look the same and need
 * another answer; refreshes that change none of these keep the answers.
 */
export function getPlanAdviceRevision(plan: AdvisedPlan): string {
  return JSON.stringify([
    plan.planId,
    plan.examDate,
    plan.steering,
    plan.areas,
    plan.bases,
    plan.examChoices,
  ]);
}
