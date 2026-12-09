import "server-only";
import { type AppliedChange, type UnchangedPlan, proposeChange } from "./_utils/apply-plan-change";
import { type PlanChangePayload } from "./_utils/plan-change-payload";
import { type PlanContext } from "./_utils/plan-context";
import { loadPlanAtToken } from "./_utils/plan-token";
import { type PlanChangeRecord } from "./_utils/replan";
import { withPlanRetry } from "./plan-conflict";
import { type PlanOperation } from "./plan-contract";

export type PlanProposalResult =
  | AppliedChange
  | UnchangedPlan
  | { status: "notDue" | "notFound" | "saved" };

/**
 * Callers pass a goal id they already resolved for the learner; `reason` is the sentence the
 * learner sees, in their language.
 */
export async function proposePlanChange({
  approval,
  goalId,
  isDue,
  operations,
  payload,
  provenance = null,
  reason,
  retryOnConflict = true,
  source,
  timeZone,
}: {
  /** "always" asks the learner even for a change small enough to apply at once. */
  approval?: "always" | "whenLarge";
  goalId: string;
  /**
   * Read against the plan each attempt proposes to, so a change that only fits the plan a caller
   * read is never made to a newer one.
   */
  isDue?: (context: PlanContext) => boolean;
  payload?: Pick<PlanChangePayload, "releaseId">;
  operations: readonly PlanOperation[];
  provenance?: PlanChangeRecord["provenance"];
  reason: string;
  retryOnConflict?: boolean;
  source: string;
  timeZone?: string;
}): Promise<PlanProposalResult> {
  const propose = async (): Promise<PlanProposalResult> => {
    const context = await loadPlanAtToken(goalId, { timeZone });

    if (!context) {
      return { status: "notFound" };
    }

    if (isDue && !isDue(context)) {
      return { status: "notDue" };
    }

    return proposeChange({ approval, context, operations, payload, provenance, reason, source });
  };

  return retryOnConflict ? withPlanRetry(propose) : propose();
}

export { proposePathChange } from "./path/edit-path";
