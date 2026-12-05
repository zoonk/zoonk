import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { planChangeInvalid, planChangedWhileSaving } from "@/lib/plan-errors";
import { readBody, readPathParams } from "@/lib/request-input";
import { changeGoalPlan } from "@zoonk/core/plans/change-goal-plan";
import { planChangeInputSchema } from "@zoonk/core/plans/plan-contract";
import { type NextRequest, NextResponse } from "next/server";

async function createChange(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/plan/changes">,
) {
  const [body, path] = await Promise.all([
    readBody(request, planChangeInputSchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const result = await changeGoalPlan({ goalId: path.goalId, input: body });

  if (result.status === "invalid") {
    return planChangeInvalid(result);
  }

  if (result.status === "conflict") {
    return planChangedWhileSaving();
  }

  if (result.status === "unchanged") {
    return NextResponse.json({
      change: null,
      date: result.date ?? null,
      minutes: result.minutes ?? null,
      reason: result.reason,
      status: result.status,
    });
  }

  if (result.status !== "applied") {
    return accessError(result.status);
  }

  return NextResponse.json({ change: result.change, reason: null, status: result.status });
}

export const POST = withApiErrorBoundary(createChange);
