import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalNextUnavailableError } from "@/lib/goal-next-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { getGoalStages } from "@zoonk/core/view-models/learn/get-goal-stages";
import { type NextRequest, NextResponse } from "next/server";

async function readGoalStages(
  _request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/stages">,
) {
  const result = await getGoalStages(await readPathParams(context, goalPathParamsSchema));

  return result.status === "ready"
    ? NextResponse.json(result.stages)
    : goalNextUnavailableError(result);
}

export const GET = withApiErrorBoundary("/v1/goals/[goalId]/stages", readGoalStages);
