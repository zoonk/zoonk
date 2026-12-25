import "server-only";
import { type Goal, db, eq, foundRow, tables } from "@zoonk/db";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { parsePlanGraph } from "../plans/path/plan-state";
import { findAudienceGoal, readAudienceInputs } from "./_utils/goal-audience-evidence";

/** Frozen once, so the opening and the graph start from the same scope. A later answer rebuilds. */
export async function startGoalAudienceBuild(goalId: string): Promise<Goal["audience"]> {
  const owner = await db.query.goals.findFirst({
    columns: { userId: true },
    where: { id: goalId },
  });

  if (!owner) {
    return null;
  }

  return writeLearnerChange<Goal["audience"]>({ userId: owner.userId }, async (tx) => {
    const goal = await findAudienceGoal(tx, goalId);

    if (!goal || goal.userId !== owner.userId) {
      const kept = await tx.query.goals.findFirst({
        columns: { audience: true },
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

    foundRow(
      await tx
        .update(tables.goals)
        .set({ audience, audienceBuildStartedAt: new Date() })
        .where(eq(tables.goals.id, goalId))
        .returning({ id: tables.goals.id }),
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
