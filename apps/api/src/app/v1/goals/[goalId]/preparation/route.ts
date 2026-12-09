import { withApiErrorBoundary } from "@/lib/api-handler";
import { serializePathPreparation } from "@/lib/goal-preparation-response";
import { learnerAccessError } from "@/lib/learner-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import {
  getGoalPreparation,
  getPathGoalPreparation,
} from "@zoonk/core/preparation/get-goal-preparation";
import { NextResponse } from "next/server";

async function getPreparation(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/preparation">,
) {
  const path = await readPathParams(context, goalPathParamsSchema);

  const [result, previous] = await Promise.all([
    getPathGoalPreparation(path.goalId),
    getGoalPreparation(path.goalId),
  ]);

  if (result.status !== "ready") {
    return learnerAccessError(result.status);
  }

  return NextResponse.json(
    serializePathPreparation(
      result.preparation,
      previous.status === "ready" ? previous.preparation : null,
    ),
  );
}

export const GET = withApiErrorBoundary(getPreparation);
