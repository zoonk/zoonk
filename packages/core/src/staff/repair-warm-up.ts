import "server-only";
import { prisma } from "@zoonk/db";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { canShowFirstLessonWarmUp, readReadyWarmUpId } from "../library/warm-ups/claim-warm-up";
import { parsePlanGraph } from "../plans/planner/plan-state";
import { getGoalRepairActor } from "./_utils/goal-repair-actor";

export type WarmUpRepairResult = {
  status:
    | "applied"
    | "forbidden"
    | "missingScope"
    | "notFound"
    | "owed"
    | "preview"
    | "unauthorized"
    | "unchanged";
};

async function findGoal(goalId: string) {
  const goal = await prisma.goal.findFirst({
    select: { plan: { select: { graph: true } }, userId: true, warmUpId: true },
    where: { id: goalId, kind: { not: "explain" }, status: "active" },
  });

  // A plan with no skills yet is still waiting for its first build, which prepares the deck.
  if (!goal?.plan || parsePlanGraph(goal.plan.graph).skills.length === 0) {
    return null;
  }

  const [shown, ready, owed] = await Promise.all([
    canShowFirstLessonWarmUp(goalId),
    readReadyWarmUpId(goal.warmUpId),
    prisma.followUp.count({
      where: { failedAt: null, key: goalId, kind: "prepareGoalWarmUp", userId: goal.userId },
    }),
  ]);

  return { needed: shown && !ready, owed: owed > 0, userId: goal.userId };
}

/**
 * Owes the warm-up deck of an active goal whose plan is built but whose deck a write cleared, for
 * a release repair by a staff login. A goal whose learner already finished a lesson never sees a
 * deck, so it's left unchanged. The run reuses a ready deck for the goal's current exam or subject
 * and writes one only when none exists. A preview writes nothing; applying needs the repair scope.
 */
export async function repairWarmUp({
  apply,
  goalId,
}: {
  apply: boolean;
  goalId: string;
}): Promise<WarmUpRepairResult> {
  const { actor, audit } = await getGoalRepairActor({
    apply,
    event: "staff.warm-up-repair",
    goalId,
  });

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const found = await findGoal(goalId);

  if (!found) {
    return { status: "notFound" };
  }

  if (!found.needed || found.owed) {
    return { status: found.needed ? "owed" : "unchanged" };
  }

  if (!apply) {
    audit({ learnerId: found.userId, status: "preview" });
    return { status: "preview" };
  }

  await oweFollowUps({
    followUps: [{ input: { goalId }, kind: "prepareGoalWarmUp" }],
    userId: found.userId,
  });

  audit({ learnerId: found.userId, status: "applied" });
  return { status: "applied" };
}
