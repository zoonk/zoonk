import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalNextUnavailableError } from "@/lib/goal-next-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { studySessionTimeZoneInputSchema } from "@zoonk/core/sessions/contract";
import { getGoalNext } from "@zoonk/core/stops/get-goal-next";
import { type NextRequest, NextResponse } from "next/server";

async function readGoalNext(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/next">,
) {
  const path = await readPathParams(context, goalPathParamsSchema);
  const query = readQueryParams(request, studySessionTimeZoneInputSchema);
  const result = await getGoalNext({ ...query, goalId: path.goalId });

  return result.status === "ready"
    ? NextResponse.json(result.next)
    : goalNextUnavailableError(result);
}

export const GET = withApiErrorBoundary("/v1/goals/[goalId]/next", readGoalNext);
