import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { planChangedWhileSaving } from "@/lib/plan-errors";
import { readBody, readPathParams } from "@/lib/request-input";
import { addBackToPlan } from "@zoonk/core/plans/add-back-to-plan";
import { planAdditionSchema } from "@zoonk/core/plans/plan-addition-contract";
import { type NextRequest, NextResponse } from "next/server";

async function addToPlan(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/plan/additions">,
) {
  const [addition, path] = await Promise.all([
    readBody(request, planAdditionSchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const result = await addBackToPlan({ ...addition, goalId: path.goalId });

  if (result.status === "conflict") {
    return planChangedWhileSaving();
  }

  if (result.status !== "applied") {
    return accessError(result.status);
  }

  return NextResponse.json({ onboardingMissions: result.onboardingMissions });
}

export const POST = withApiErrorBoundary("/v1/goals/[goalId]/plan/additions", addToPlan);
