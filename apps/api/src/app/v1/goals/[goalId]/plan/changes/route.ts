import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { planChangeInvalid, planChangedWhileSaving } from "@/lib/plan-errors";
import { readBody, readPathParams } from "@/lib/request-input";
import { changeGoalPath } from "@zoonk/core/plans/change-goal-plan";
import { pathChangeInputSchema } from "@zoonk/core/plans/path-plan-contract";
import { unlessPlanConflict } from "@zoonk/core/plans/plan-conflict";
import { type NextRequest, NextResponse } from "next/server";

async function createChange(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/plan/changes">,
) {
  const [body, path] = await Promise.all([
    readBody(request, pathChangeInputSchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const result = await unlessPlanConflict(() =>
    changeGoalPath({ goalId: path.goalId, input: body }),
  );

  if (!result) {
    return planChangedWhileSaving();
  }

  if (result.status === "invalid") {
    return planChangeInvalid(result);
  }

  if (result.status === "unchanged") {
    return NextResponse.json({
      change: null,
      onboardingMissions: result.onboardingMissions,
      reason: result.reason ?? null,
      status: result.status,
    });
  }

  if (result.status !== "applied") {
    return accessError(result.status);
  }

  return NextResponse.json({
    change: result.change,
    onboardingMissions: result.onboardingMissions,
    reason: null,
    status: result.status,
  });
}

export const POST = withApiErrorBoundary("/v1/goals/[goalId]/plan/changes", createChange);
