import { withApiErrorBoundary } from "@/lib/api-handler";
import { learnerAccessError } from "@/lib/learner-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { getPathProgressView } from "@zoonk/core/view-models/progress/get-progress-view";
import { NextResponse } from "next/server";

async function getProgress(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/progress">,
) {
  const path = await readPathParams(context, goalPathParamsSchema);

  const result = await getPathProgressView({ goalId: path.goalId });

  return result.status === "ready"
    ? NextResponse.json(result.progress)
    : learnerAccessError(result.status === "unauthorized" ? "unauthorized" : "notFound");
}

export const GET = withApiErrorBoundary("/v1/goals/[goalId]/progress", getProgress);
