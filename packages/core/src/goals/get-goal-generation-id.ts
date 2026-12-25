import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getLearnerSession } from "../users/get-session";

export type GoalGenerationIdResult =
  | { generationId: string | null; status: "ready" }
  | { status: "notFound" | "unauthorized" };

/** Uncached: a wait polls it until a run is saved on the goal. */
export async function getGoalGenerationId({
  goalId,
}: {
  goalId: string;
}): Promise<GoalGenerationIdResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (!isUuid(goalId)) {
    return { status: "notFound" };
  }

  const organizationId = session.site?.organizationId;

  const goal = await db.query.goals.findFirst({
    columns: { generationRunId: true },
    where: { id: goalId, ...(organizationId && { organizationId }), userId: session.user.id },
  });

  return goal ? { generationId: goal.generationRunId, status: "ready" } : { status: "notFound" };
}
