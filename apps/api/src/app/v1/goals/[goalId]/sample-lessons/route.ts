import { withApiErrorBoundary } from "@/lib/api-handler";
import { learnerAccessError } from "@/lib/learner-errors";
import { sampleLessonsQuerySchema } from "@/lib/openapi/schemas/courses";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { listGoalSampleLessons } from "@zoonk/core/catalog/goal-sample-lessons";
import { NextResponse } from "next/server";

async function getGoalSampleLessons(
  request: Request,
  context: RouteContext<"/v1/goals/[goalId]/sample-lessons">,
) {
  const path = await readPathParams(context, goalPathParamsSchema);
  const { language } = readQueryParams(request, sampleLessonsQuerySchema);
  const result = await listGoalSampleLessons({ goalId: path.goalId, language });

  return result.status === "ready"
    ? NextResponse.json({ lessons: result.lessons })
    : learnerAccessError(result.status);
}

export const GET = withApiErrorBoundary("/v1/goals/[goalId]/sample-lessons", getGoalSampleLessons);
