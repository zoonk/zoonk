import "server-only";
import { type Goal, found, prisma } from "@zoonk/db";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { parsePlanGraph } from "../plans/path/plan-state";
import { findAudienceGoal, readAudienceInputs } from "./_utils/goal-audience-evidence";

/** Frozen once, so the opening and the graph start from the same scope. A later answer rebuilds. */
export async function startGoalAudienceBuild(goalId: string): Promise<Goal["audience"]> {
  const owner = await prisma.orm.public.Goal.where({ id: goalId }).select("userId").first();

  if (!owner) {
    return null;
  }

  return writeLearnerChange<Goal["audience"]>({ userId: owner.userId }, async (tx) => {
    const goal = await findAudienceGoal(tx, goalId);

    if (!goal || goal.userId !== owner.userId) {
      const kept = await tx.orm.public.Goal.where({ id: goalId, userId: owner.userId })
        .select("audience")
        .first();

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

    await found(
      tx.orm.public.Goal.where({ id: goalId }).updateAll({
        audience,
        audienceBuildStartedAt: new Date(),
      }),
    );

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
