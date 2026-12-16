import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getRequestPlatform } from "../analytics/request-platform";
import { goalPreparationSchema } from "../follow-ups/follow-up-contract";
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

type PreparedGoal = NonNullable<Awaited<ReturnType<typeof findGoal>>>;

function findGoal(goalId: string) {
  return prisma.goal.findUnique({
    select: {
      details: true,
      examBlueprintId: true,
      generationRunId: true,
      kind: true,
      primaryCourseId: true,
      replacesGoalId: true,
      researchRunId: true,
      sourcePlanId: true,
      status: true,
      userId: true,
    },
    where: { id: goalId },
  });
}

/** A shared plan and a catalog course already hold what research would find. */
function needsResearch(goal: PreparedGoal): boolean {
  if (goal.sourcePlanId || !isResearchedGoalKind(goal.kind)) {
    return false;
  }

  const startsCourse =
    !goal.replacesGoalId && isJsonObject(goal.details) && readCourseStart(goal.details) !== null;

  return !startsCourse || isResearchedCourseStart(goal);
}

/** Internal: the caller authorized the goal. `owed` is null once its first run was saved. */
export async function readGoalPreparation(goalId: string) {
  const goal = await findGoal(goalId);

  if (!goal || goal.status === "archived") {
    return null;
  }

  const { generationRunId, kind, researchRunId, sourcePlanId, userId } = goal;

  const row = generationRunId
    ? null
    : await prisma.followUp.findUnique({
        where: { userKindKey: { key: goalId, kind: "prepareGoal", userId } },
      });

  return {
    generationId: generationRunId,
    kind,
    owed: row && {
      copiesPlan: sourcePlanId !== null,
      platform: goalPreparationSchema.parse(row.input).platform,
      research: needsResearch(goal),
    },
    researchId: researchRunId,
  };
}
