import "server-only";
import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { getRequestPlatform } from "../analytics/request-platform";
import { goalPreparationSchema } from "../follow-ups/follow-up-contract";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { finishLinkedPlan } from "../plans/finish-linked-plan";
import { isResearchedCourseStart, isResearchedGoalKind } from "./goal-research";

export async function oweGoalPreparation(db: TransactionClient, goal: Goal, fromCourse: boolean) {
  const research =
    !goal.sourcePlanId &&
    isResearchedGoalKind(goal.kind) &&
    (!fromCourse || Boolean(goal.replacesGoalId) || isResearchedCourseStart(goal));

  const input = { goalId: goal.id, platform: await getRequestPlatform(), research };

  await oweFollowUps({ db, followUps: [{ input, kind: "prepareGoal" }], userId: goal.userId });
}

export async function readGoalPreparation(goalId: string) {
  const snapshot = await prisma.$transaction(
    async (db) => {
      const goal = await db.goal.findUnique({
        select: {
          generationRunId: true,
          kind: true,
          researchRunId: true,
          sourcePlanId: true,
          status: true,
          userId: true,
        },
        where: { id: goalId },
      });

      const row = goal
        ? await db.followUp.findUnique({
            where: { userKindKey: { key: goalId, kind: "prepareGoal", userId: goal.userId } },
          })
        : null;

      return { goal, row };
    },
    { isolationLevel: "RepeatableRead" },
  );

  const { goal, row } = snapshot;

  if (!goal || goal.status === "archived") {
    return null;
  }

  if (row && goal.sourcePlanId) {
    await finishLinkedPlan(goalId);
  }

  return {
    generationId: goal.generationRunId,
    kind: goal.kind,
    owed: row
      ? { id: row.id, revision: row.revision, ...goalPreparationSchema.parse(row.input) }
      : null,
    researchId: goal.researchRunId,
  };
}

export async function recordInitialResearch({
  goalId,
  researchId,
}: {
  goalId: string;
  researchId: string;
}) {
  await prisma.goal.updateMany({
    data: { researchRunId: researchId },
    where: { id: goalId, researchRunId: null },
  });
}
