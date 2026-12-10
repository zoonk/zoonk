import { accessError, createErrorResponse, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { goalRefusedError, planChangeInvalid, targetRegionNotOffered } from "@/lib/plan-errors";
import { readBody, readPathParams } from "@/lib/request-input";
import { getPathGoal } from "@zoonk/core/goals/get-goal";
import { pathGoalUpdateInputSchema } from "@zoonk/core/goals/goal-path-contract";
import { updatePathGoal } from "@zoonk/core/goals/update-path-goal";
import { type NextRequest, NextResponse } from "next/server";

async function readGoal(_request: Request, context: RouteContext<"/v1/goals/[goalId]">) {
  const path = await readPathParams(context, goalPathParamsSchema);

  const result = await getPathGoal(path.goalId);

  return result.status === "ready" ? NextResponse.json(result.goal) : accessError(result.status);
}

async function editGoal(request: NextRequest, context: RouteContext<"/v1/goals/[goalId]">) {
  const [body, path] = await Promise.all([
    readBody(request, pathGoalUpdateInputSchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const result = await updatePathGoal({ goalId: path.goalId, input: body });

  if (result.status === "invalid") {
    return planChangeInvalid(result);
  }

  if (result.status === "limitReached") {
    return goalRefusedError({ limit: result.limit, status: "limitReached" });
  }

  if (result.status === "countryNotOffered") {
    return createErrorResponse({
      code: "CONTENT_COUNTRY_NOT_OFFERED",
      message: "This goal cannot use that content country",
      status: httpStatus.unprocessableEntity,
    });
  }

  if (result.status === "regionNotOffered") {
    return targetRegionNotOffered();
  }

  if (result.status !== "updated") {
    return accessError(result.status);
  }

  return NextResponse.json({ goal: result.goal });
}

export const GET = withApiErrorBoundary("/v1/goals/[goalId]", readGoal);
export const PATCH = withApiErrorBoundary("/v1/goals/[goalId]", editGoal);
