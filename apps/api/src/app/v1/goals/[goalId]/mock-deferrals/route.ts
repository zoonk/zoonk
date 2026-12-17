import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { studySessionError } from "@/lib/study-session-errors";
import { deferMock } from "@zoonk/core/stops/defer-mock";
import { deferMockBodySchema } from "@zoonk/core/stops/stop-action-contract";
import { type NextRequest, NextResponse } from "next/server";

async function deferGoalMock(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/mock-deferrals">,
) {
  const [body, { goalId }] = await Promise.all([
    readBody(request, deferMockBodySchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const result = await deferMock({ ...body, goalId });
  return result.status === "ready" ? NextResponse.json(result.next) : studySessionError(result);
}

export const POST = withApiErrorBoundary("/v1/goals/[goalId]/mock-deferrals", deferGoalMock);
