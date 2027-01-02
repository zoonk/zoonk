import "server-only";
import { type Goal, type GoalKind, db, matching, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { toUsageClaimTarget } from "../entitlements/_utils/usage-claim-target";
import { claimUsage } from "../entitlements/claim-usage";
import { type RefusedUsage, type UsageDecision } from "../entitlements/contract";
import { NEW_ATTEMPT_COST_MICROS } from "../entitlements/limits";
import { claimNewAttempt } from "../goals/claim-new-attempt";
import { type GoalRebuildFollowUp, requestGoalRebuild } from "../goals/goal-rebuild-follow-up";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { parsePlanGraph } from "../plans/path/plan-state";

export type GoalGenerationAccess =
  | { goal: { followUp?: GoalRebuildFollowUp; id: string; kind: GoalKind }; status: "ready" }
  | RefusedUsage
  | { status: "notFound" }
  | { status: "unauthorized" };

/** A build that gave up starts from nothing, so building again is paid for; a saved plan only continues. */
async function claimBuildAfterFailure(goal: Goal): Promise<UsageDecision> {
  const plan = await db.query.plans.findFirst({
    columns: { buildFailedAt: true, graph: true },
    where: { goalId: goal.id },
  });

  return plan?.buildFailedAt && parsePlanGraph(plan.graph).skills.length === 0
    ? claimNewAttempt({
        failure: plan.buildFailedAt.toISOString(),
        goalId: goal.id,
        work: goal.kind === "explain" ? "explanation" : "build",
      })
    : { status: "allowed" };
}

/**
 * Requires ownership. A rebuild that's owed is admitted by its own run; a build after one that
 * failed, and fitting the plan to newer research, each claim what they cost.
 */
export async function getGoalGenerationAccess({
  goalId,
  researchId,
}: {
  goalId: string;
  researchId?: string;
}): Promise<GoalGenerationAccess> {
  if (!isUuid(goalId)) {
    return { status: "notFound" };
  }

  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const ready = async (): Promise<GoalGenerationAccess> => {
    const followUp = await requestGoalRebuild(owned.goal);
    const claim = followUp ? null : await claimBuildAfterFailure(owned.goal);

    if (claim && claim.status !== "allowed") {
      return claim;
    }

    return {
      goal: { ...(followUp ? { followUp } : {}), id: owned.goal.id, kind: owned.goal.kind },
      status: "ready",
    };
  };

  if (!researchId) {
    return ready();
  }

  const built = await db.$count(
    tables.plans,
    matching.plans({ generatedAt: { isNotNull: true }, goalId }),
  );

  if (built === 0) {
    return ready();
  }

  // Requests sent at once see the same last run, so they share the claim of the one run they start.
  const usage = await claimUsage({
    costMicros: NEW_ATTEMPT_COST_MICROS.build,
    kind: "assist",
    subject: { goalId },
    targetId: toUsageClaimTarget(`reconcile:${goalId}:${researchId}:${owned.goal.generationRunId}`),
  });

  if (usage.status === "unauthorized") {
    return usage;
  }

  return usage.status === "allowed" ? ready() : usage;
}
