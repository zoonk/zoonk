import "server-only";
import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getRequestPlatform } from "../analytics/request-platform";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { readCourseStart } from "./course-start-details";
import { isResearchedCourseStart, isResearchedGoalKind } from "./goal-research";

export async function oweGoalPreparation(
  db: TransactionClient,
  { goalId, userId }: { goalId: string; userId: string },
): Promise<void> {
  const input = { goalId, platform: await getRequestPlatform() };

  await oweFollowUps({ db, followUps: [{ input, kind: "prepareGoal" }], userId });
}

/** A shared plan and a catalog course already hold what research would find. */
function needsResearch(
  goal: Pick<
    Goal,
    "details" | "examBlueprintId" | "kind" | "primaryCourseId" | "replacesGoalId" | "sourcePlanId"
  >,
): boolean {
  if (goal.sourcePlanId || !isResearchedGoalKind(goal.kind)) {
    return false;
  }

  const startsCourse =
    !goal.replacesGoalId && isJsonObject(goal.details) && readCourseStart(goal.details) !== null;

  return !startsCourse || isResearchedCourseStart(goal);
}

/** Internal: the caller authorized the goal. */
export async function readGoalPreparation(goalId: string) {
  const goal = await prisma.orm.public.Goal.where({ id: goalId })
    .select(
      "details",
      "examBlueprintId",
      "generationRunId",
      "kind",
      "primaryCourseId",
      "replacesGoalId",
      "researchRunId",
      "sourcePlanId",
      "status",
    )
    .first();

  if (!goal || goal.status === "archived") {
    return null;
  }

  return {
    copiesPlan: goal.sourcePlanId !== null,
    generationId: goal.generationRunId,
    kind: goal.kind,
    needsResearch: needsResearch(goal),
    researchId: goal.researchRunId,
  };
}
