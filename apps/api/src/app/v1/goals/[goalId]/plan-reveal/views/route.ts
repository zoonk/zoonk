import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { markPlanRevealed } from "@zoonk/core/goals/mark-plan-revealed";
import { NextResponse } from "next/server";

async function createView(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/plan-reveal/views">,
) {
  const path = await readPathParams(context, goalPathParamsSchema);
  const result = await markPlanRevealed(path.goalId);

  if (result.status !== "ready") {
    return accessError(result.status);
  }

  return NextResponse.json({ onboardingMissions: result.onboardingMissions });
}

export const POST = withApiErrorBoundary("/v1/goals/[goalId]/plan-reveal/views", createView);
