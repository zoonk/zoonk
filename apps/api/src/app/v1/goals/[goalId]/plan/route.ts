import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { getGoalPath } from "@zoonk/core/plans/get-goal-plan";
import { NextResponse } from "next/server";

async function readPlan(_request: Request, context: RouteContext<"/v1/goals/[goalId]/plan">) {
  const path = await readPathParams(context, goalPathParamsSchema);

  const result = await getGoalPath(path.goalId);

  return result.status === "ready" ? NextResponse.json(result.plan) : accessError(result.status);
}

export const GET = withApiErrorBoundary("/v1/goals/[goalId]/plan", readPlan);
