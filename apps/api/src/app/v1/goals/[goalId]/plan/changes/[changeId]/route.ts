import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { planChangePathParamsSchema } from "@/lib/openapi/schemas/paths";
import { planChangeConflict, planChangeInvalid } from "@/lib/plan-errors";
import { readBody, readPathParams } from "@/lib/request-input";
import { decidePathChange } from "@zoonk/core/plans/path/decide-path-change";
import { pathChangeDecisionInputSchema } from "@zoonk/core/plans/plan-decision-contract";
import { type NextRequest, NextResponse } from "next/server";

async function decideChange(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/plan/changes/[changeId]">,
) {
  const [body, path] = await Promise.all([
    readBody(request, pathChangeDecisionInputSchema),
    readPathParams(context, planChangePathParamsSchema),
  ]);

  const result = await decidePathChange({
    changeId: path.changeId,
    decision: body,
    goalId: path.goalId,
  });

  if (result.status === "invalid") {
    return planChangeInvalid(result);
  }

  if (result.status === "conflict" || result.status === "gone") {
    return planChangeConflict();
  }

  if (result.status !== "updated") {
    return accessError(result.status);
  }

  return NextResponse.json({ ...result.change, onboardingMissions: result.onboardingMissions });
}

export const POST = withApiErrorBoundary(
  "/v1/goals/[goalId]/plan/changes/[changeId]",
  decideChange,
);
