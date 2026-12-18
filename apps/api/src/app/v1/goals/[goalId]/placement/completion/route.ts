import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { learnerAccessError, noFromScratchError } from "@/lib/learner-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { finishGoalPlacement } from "@zoonk/core/learner/placement/finish-goal-placement";
import { placementCompletionInputSchema } from "@zoonk/core/learner/placement/placement-contract";
import { type NextRequest, NextResponse } from "next/server";

async function completePlacement(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/placement/completion">,
) {
  const [body, path] = await Promise.all([
    readBody(request, placementCompletionInputSchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const result = await finishGoalPlacement({ goalId: path.goalId, input: body });

  if (result.status === "unavailable") {
    return noFromScratchError();
  }

  if (result.status === "staleAttempt") {
    return errors.conflict("This placement attempt is no longer open");
  }

  if (result.status !== "ready") {
    return learnerAccessError(result.status);
  }

  return NextResponse.json({ ...result.completion, onboardingMissions: result.onboardingMissions });
}

export const POST = withApiErrorBoundary(
  "/v1/goals/[goalId]/placement/completion",
  completePlacement,
);
