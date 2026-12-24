import "server-only";
import { prisma } from "@zoonk/db";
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

  const goal = await prisma.orm.public.Goal.where({ id: goalId, userId: session.user.id })
    .with((query) => organizationId !== undefined && query.where({ organizationId }))
    .select("generationRunId")
    .first();

  return goal ? { generationId: goal.generationRunId, status: "ready" } : { status: "notFound" };
}
