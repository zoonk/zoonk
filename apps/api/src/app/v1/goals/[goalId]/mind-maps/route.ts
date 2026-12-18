import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { learnerAccessError } from "@/lib/learner-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { findGoalMindMaps } from "@zoonk/core/mind-maps/list-goal-mind-maps";
import { NextResponse } from "next/server";

async function getGoalMindMaps(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/mind-maps">,
) {
  const path = await readPathParams(context, goalPathParamsSchema);

  const result = await findGoalMindMaps(path.goalId);

  if (result.status !== "ready") {
    return learnerAccessError(result.status === "unauthorized" ? "unauthorized" : "notFound");
  }

  return NextResponse.json(withApiImageUrls(result.mindMaps));
}

export const GET = withApiErrorBoundary("/v1/goals/[goalId]/mind-maps", getGoalMindMaps);
