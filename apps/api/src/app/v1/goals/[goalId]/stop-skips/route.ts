import { serializeStory } from "@/lib/activity-response";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { studySessionError } from "@/lib/study-session-errors";
import { skipStop } from "@zoonk/core/sets/skip-stop";
import { skipStopBodySchema } from "@zoonk/core/sets/stop-action-contract";
import { type NextRequest, NextResponse } from "next/server";

async function skipGoalStop(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/stop-skips">,
) {
  const [body, { goalId }] = await Promise.all([
    readBody(request, skipStopBodySchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const result = await skipStop({ ...body, goalId });

  if (result.status === "skipped") {
    return NextResponse.json({ ...result, story: result.story && serializeStory(result.story) });
  }

  return result.status === "changed" ? NextResponse.json(result) : studySessionError(result);
}

export const POST = withApiErrorBoundary(skipGoalStop);
