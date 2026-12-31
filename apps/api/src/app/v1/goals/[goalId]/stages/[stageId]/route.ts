import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalNextUnavailableError } from "@/lib/goal-next-errors";
import { goalStagePathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { studySessionTimeZoneInputSchema } from "@zoonk/core/sessions/contract";
import { getGoalStage } from "@zoonk/core/view-models/learn/get-goal-stage";
import { type NextRequest, NextResponse } from "next/server";

async function readGoalStage(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/stages/[stageId]">,
) {
  const path = await readPathParams(context, goalStagePathParamsSchema);
  const query = readQueryParams(request, studySessionTimeZoneInputSchema);
  const result = await getGoalStage({ ...query, ...path });

  if (result.status === "ready") {
    return NextResponse.json(result.picked);
  }

  return goalNextUnavailableError(
    result.status === "stageNotFound" ? { status: "notFound" } : { status: result.status },
  );
}

export const GET = withApiErrorBoundary("/v1/goals/[goalId]/stages/[stageId]", readGoalStage);
