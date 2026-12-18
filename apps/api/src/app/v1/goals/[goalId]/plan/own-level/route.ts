import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { changeOwnLevel } from "@zoonk/core/plans/change-own-level";
import { ownLevelChangeInputSchema } from "@zoonk/core/plans/own-level-contract";
import { type NextRequest, NextResponse } from "next/server";

async function updateOwnLevel(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/plan/own-level">,
) {
  const [body, path] = await Promise.all([
    readBody(request, ownLevelChangeInputSchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const result = await changeOwnLevel({ goalId: path.goalId, input: body });

  if (result.status !== "ready") {
    return accessError(result.status);
  }

  return NextResponse.json({ ...result.ownLevel, onboardingMissions: result.onboardingMissions });
}

export const POST = withApiErrorBoundary("/v1/goals/[goalId]/plan/own-level", updateOwnLevel);
