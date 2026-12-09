import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { serializePlanPath } from "@/lib/plan-path-response";
import { readPathParams } from "@/lib/request-input";
import { getGoalPath, getGoalPlan } from "@zoonk/core/plans/get-goal-plan";
import { NextResponse } from "next/server";

async function readPlan(_request: Request, context: RouteContext<"/v1/goals/[goalId]/plan">) {
  const path = await readPathParams(context, goalPathParamsSchema);

  const [result, previous] = await Promise.all([
    getGoalPath(path.goalId),
    getGoalPlan(path.goalId),
  ]);

  return result.status === "ready"
    ? NextResponse.json(
        serializePlanPath(result.plan, previous.status === "ready" ? previous.plan : undefined),
      )
    : accessError(result.status);
}

export const GET = withApiErrorBoundary(readPlan);
