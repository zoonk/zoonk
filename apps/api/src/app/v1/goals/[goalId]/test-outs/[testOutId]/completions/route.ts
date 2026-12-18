import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { learnerAccessError } from "@/lib/learner-errors";
import { goalTestOutPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { finishTestOut } from "@zoonk/core/learner/test-out/finish-test-out";
import { NextResponse } from "next/server";

async function finishTestOutRoute(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/test-outs/[testOutId]/completions">,
) {
  const path = await readPathParams(context, goalTestOutPathParamsSchema);
  const result = await finishTestOut(path);

  return result.status === "ready"
    ? NextResponse.json(
        withApiImageUrls({
          ...result.testOut,
          generationId: null,
          onboardingMissions: result.onboardingMissions,
        }),
      )
    : learnerAccessError(result.status);
}

export const POST = withApiErrorBoundary(
  "/v1/goals/[goalId]/test-outs/[testOutId]/completions",
  finishTestOutRoute,
);
