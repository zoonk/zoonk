import { httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { learnerAccessError } from "@/lib/learner-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { requestGoalMindMaps } from "@zoonk/core/mind-maps/request-goal-mind-maps";
import { NextResponse } from "next/server";

async function createGoalMindMapGenerations(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/mind-maps/generations">,
) {
  const path = await readPathParams(context, goalPathParamsSchema);

  const result = await requestGoalMindMaps(path);

  if (result.status !== "ready") {
    return learnerAccessError(result.status);
  }

  return NextResponse.json(result.generations, { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary(
  "/v1/goals/[goalId]/mind-maps/generations",
  createGoalMindMapGenerations,
);
