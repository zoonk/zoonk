import { withApiErrorBoundary } from "@/lib/api-handler";
import { learnerAccessError } from "@/lib/learner-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { getPathGoalPreparation } from "@zoonk/core/preparation/get-goal-preparation";
import { NextResponse } from "next/server";

async function getPreparation(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/preparation">,
) {
  const path = await readPathParams(context, goalPathParamsSchema);

  const result = await getPathGoalPreparation(path.goalId);

  return result.status === "ready"
    ? NextResponse.json(result.preparation)
    : learnerAccessError(result.status);
}

export const GET = withApiErrorBoundary("/v1/goals/[goalId]/preparation", getPreparation);
