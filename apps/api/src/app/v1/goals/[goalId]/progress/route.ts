import { withApiErrorBoundary } from "@/lib/api-handler";
import { serializePathPreparation } from "@/lib/goal-preparation-response";
import { learnerAccessError } from "@/lib/learner-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import {
  getPathProgressView,
  getProgressView,
} from "@zoonk/core/view-models/progress/get-progress-view";
import { NextResponse } from "next/server";

async function getProgress(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/progress">,
) {
  const path = await readPathParams(context, goalPathParamsSchema);

  const [result, previous] = await Promise.all([
    getPathProgressView({ goalId: path.goalId }),
    getProgressView({ goalId: path.goalId }),
  ]);

  if (result.status !== "ready") {
    return learnerAccessError(result.status === "unauthorized" ? "unauthorized" : "notFound");
  }

  const { goal, preparation, stillNeeded } = result.progress;
  const legacy = previous.status === "ready" ? previous.progress : undefined;
  const areas = new Map(legacy?.stillNeeded.areas.map((area) => [area.areaId, area]));

  return NextResponse.json({
    ...result.progress,
    goal: { ...legacy?.goal, ...goal },
    preparation: preparation ? serializePathPreparation(preparation, legacy?.preparation) : null,
    stillNeeded: {
      ...legacy?.stillNeeded,
      ...stillNeeded,
      areas: stillNeeded.areas.map((area) => ({ ...areas.get(area.areaId), ...area })),
    },
  });
}

export const GET = withApiErrorBoundary(getProgress);
