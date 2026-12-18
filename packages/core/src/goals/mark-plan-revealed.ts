import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../cache/tags";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { type OnboardingMissionsView } from "../onboarding-missions/onboarding-missions-contract";
import { loadOnboardingMissionsView } from "../onboarding-missions/onboarding-missions-view";
import {
  type OnboardingSettlement,
  settleOnboardingMissions,
} from "../onboarding-missions/settle-onboarding-missions";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { parsePlanGraph } from "../plans/path/plan-state";
import { updateLearningProfile } from "../profile/update-learning-profile";
import { findActiveGoalId } from "./_utils/goal-view";
import { readGoalRebuildRequest, setGoalRebuildAudience } from "./goal-rebuild-follow-up";

export type PlanRevealedResult =
  | { onboardingMissions: OnboardingMissionsView | null; status: "ready" }
  | { status: "notFound" | "unauthorized" };

/**
 * Keeps the first time. Today reads the goal again, so it stops answering `preparing`. The goal
 * whose plan the learner starts becomes the one they study, so the step it opens and Today are its.
 */
export async function markPlanRevealed(goalId: string): Promise<PlanRevealedResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return { status: owned.status };
  }

  let finished: OnboardingSettlement["finished"] = [];

  if (!owned.goal.planRevealedAt) {
    const plan = await prisma.plan.findUnique({ select: { id: true }, where: { goalId } });

    finished = await writeLearnerChange(
      { lockPlanIds: plan ? [plan.id] : [], userId: owned.userId },
      async (tx) => {
        const goal = await tx.goal.findFirst({
          include: { plan: { select: { graph: true, id: true } } },
          where: { id: goalId, planRevealedAt: null, userId: owned.userId },
        });

        if (!goal) {
          return unchanged([]);
        }

        await tx.goal.update({ data: { planRevealedAt: new Date() }, where: { id: goalId } });

        // Every onboarding answer is in by the reveal: what they say about the learner is remembered.
        await oweFollowUps({
          db: tx,
          followUps: [{ input: { goalId }, kind: "rememberOnboarding" }],
          userId: owned.userId,
        });

        if (
          !goal.audienceChoice &&
          goal.audienceEvidenceHash &&
          goal.audienceJudgedPractitioner !== null &&
          goal.plan &&
          parsePlanGraph(goal.plan.graph).skills.length > 0
        ) {
          const owed = await readGoalRebuildRequest({ db: tx, goal });
          const audience = owed?.audience;

          const judged = goal.audienceJudgedPractitioner ? "practitioner" : "general";

          // The learner now sees the plan, so its lessons stay: a rebuild for the judged reader
          // that hasn't landed yet is dropped.
          if (owed && audience && audience === judged) {
            await setGoalRebuildAudience({ db: tx, goal });
          }
        }

        const settled = await settleOnboardingMissions(tx, { userId: owned.userId });
        return settled.finished;
      },
    );

    revalidateCacheTags([getGoalsCacheTag(owned.userId)]);
  }

  if ((await findActiveGoalId(owned.userId)) !== goalId) {
    await updateLearningProfile({ activeGoalId: goalId });
  }

  return {
    onboardingMissions: await loadOnboardingMissionsView({
      finished,
      goalId,
      userId: owned.userId,
    }),
    status: "ready",
  };
}
