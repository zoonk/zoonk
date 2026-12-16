import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { parsePlanGraph } from "../plans/path/plan-state";
import { findAudienceGoal, readAudienceInputs } from "./_utils/goal-audience-evidence";

/**
 * Freezes the audience before the opening and the graph start from the same scope, from what the
 * learner's background says so far. A later answer is judged on its own, and rebuilds when it
 * changes whom the goal is for.
 */
export async function startGoalAudienceBuild(goalId: string): Promise<Goal["audience"]> {
  const owner = await prisma.goal.findUnique({ select: { userId: true }, where: { id: goalId } });

  if (!owner) {
    return null;
  }

  return writeLearnerChange<Goal["audience"]>({ userId: owner.userId }, async (tx) => {
    const goal = await findAudienceGoal(tx, goalId);

    if (!goal || goal.userId !== owner.userId) {
      const kept = await tx.goal.findUnique({
        select: { audience: true },
        where: { id: goalId, userId: owner.userId },
      });

      return unchanged(kept?.audience ?? null);
    }

    if (goal.audienceBuildStartedAt || parsePlanGraph(goal.plan?.graph).skills.length > 0) {
      return unchanged(goal.audience);
    }

    const { hash } = await readAudienceInputs({ goal, tx });
    const judged = hash !== null && hash === goal.audienceEvidenceHash;

    const inferred = judged ? goal.audienceJudgedPractitioner : goal.audience === "practitioner";

    const practitioner = goal.audienceChoice ? goal.audienceChoice === "practitioner" : inferred;
    const audience = practitioner ? ("practitioner" as const) : null;

    await tx.goal.update({
      data: { audience, audienceBuildStartedAt: new Date() },
      where: { id: goalId },
    });

    if (!goal.audienceChoice && hash && !judged) {
      await oweFollowUps({
        db: tx,
        followUps: [{ input: { goalId }, kind: "judgeGoalAudience" }],
        userId: goal.userId,
      });
    }

    return audience;
  });
}
