import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../cache/tags";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { parsePlanGraph } from "../plans/planner/plan-state";
import { updateLearningProfile } from "../profile/update-learning-profile";
import { writeRevealedAudienceProposal } from "./_utils/goal-audience-proposal";
import { findActiveGoalId } from "./_utils/goal-view";
import { getAudienceRebuildTarget } from "./goal-rebuild-follow-up";

export type PlanRevealedResult = { status: "notFound" | "ready" | "unauthorized" };

/**
 * Keeps the first time. Today reads the goal again, so it stops answering `preparing`. The goal
 * whose plan the learner starts becomes the one they study, so the step it opens and Today are its.
 */
export async function markPlanRevealed(goalId: string): Promise<PlanRevealedResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return { status: owned.status };
  }

  if (!owned.goal.planRevealedAt) {
    const plan = await prisma.plan.findUnique({ select: { id: true }, where: { goalId } });

    await writeLearnerChange(
      { lockPlanIds: plan ? [plan.id] : [], userId: owned.userId },
      async (tx) => {
        const goal = await tx.goal.findFirst({
          include: { plan: { select: { graph: true, id: true } } },
          where: { id: goalId, planRevealedAt: null, userId: owned.userId },
        });

        if (!goal) {
          return unchanged(false);
        }

        await tx.goal.update({ data: { planRevealedAt: new Date() }, where: { id: goalId } });

        if (
          !goal.audienceChoice &&
          goal.audienceEvidenceHash &&
          goal.audienceJudgedAt &&
          goal.plan &&
          parsePlanGraph(goal.plan.graph).skills.length > 0
        ) {
          const owed = await tx.followUp.findUnique({
            where: {
              userKindKey: { key: goalId, kind: "rebuildGoalCurriculum", userId: owned.userId },
            },
          });

          const audience = getAudienceRebuildTarget(owed?.input);

          const judged = goal.audienceJudgedPractitioner ? "practitioner" : "general";

          if (owed && audience && audience === judged) {
            await tx.followUp.delete({ where: { id: owed.id } });

            await writeRevealedAudienceProposal({
              audience,
              goal,
              hash: goal.audienceEvidenceHash,
              planId: goal.plan.id,
              tx,
            });
          }
        }

        return true;
      },
    );

    revalidateCacheTags([getGoalsCacheTag(owned.userId)]);
  }

  if ((await findActiveGoalId(owned.userId)) !== goalId) {
    await updateLearningProfile({ activeGoalId: goalId });
  }

  return { status: "ready" };
}
