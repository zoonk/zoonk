import { accessError, createErrorResponse, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { mergeGoalResponse } from "@/lib/goal-response";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { goalRefusedError, planChangeInvalid, targetRegionNotOffered } from "@/lib/plan-errors";
import { readBody, readPathParams } from "@/lib/request-input";
import { getGoal, getPathGoal } from "@zoonk/core/goals/get-goal";
import { goalUpdateInputSchema } from "@zoonk/core/goals/goal-contract";
import { updateGoal } from "@zoonk/core/goals/update-goal";
import { type NextRequest, NextResponse } from "next/server";

async function readGoal(_request: Request, context: RouteContext<"/v1/goals/[goalId]">) {
  const path = await readPathParams(context, goalPathParamsSchema);

  const [result, previous] = await Promise.all([getPathGoal(path.goalId), getGoal(path.goalId)]);

  return result.status === "ready"
    ? NextResponse.json(
        mergeGoalResponse(result.goal, previous.status === "ready" ? previous.goal : undefined),
      )
    : accessError(result.status);
}

async function editGoal(request: NextRequest, context: RouteContext<"/v1/goals/[goalId]">) {
  const [body, path] = await Promise.all([
    readBody(request, goalUpdateInputSchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const result = await updateGoal({ goalId: path.goalId, input: body });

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

  const pathGoal = await getPathGoal(path.goalId);

  return NextResponse.json({
    change: result.change,
    goal: pathGoal.status === "ready" ? mergeGoalResponse(pathGoal.goal, result.goal) : result.goal,
  });
}

export const GET = withApiErrorBoundary(readGoal);
export const PATCH = withApiErrorBoundary(editGoal);
