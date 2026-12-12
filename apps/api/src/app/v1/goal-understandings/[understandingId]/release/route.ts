import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { usageDecisionError } from "@/lib/lesson-player-errors";
import { goalUnderstandingPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { releaseConfirmedSetupInputSchema } from "@zoonk/core/view-models/onboarding/path-onboarding-contract";
import { releaseConfirmedSetup } from "@zoonk/core/view-models/onboarding/revise-onboarding-draft";
import { type NextRequest } from "next/server";

async function releaseSetup(
  request: NextRequest,
  context: RouteContext<"/v1/goal-understandings/[understandingId]/release">,
) {
  const [path, body] = await Promise.all([
    readPathParams(context, goalUnderstandingPathParamsSchema),
    readBody(request, releaseConfirmedSetupInputSchema),
  ]);

  const result = await releaseConfirmedSetup({
    draftId: path.understandingId,
    goalIds: body.goalIds,
  });

  if (result.status === "conflict") {
    return errors.conflict("This goal can't be changed now");
  }

  if (result.status !== "allowed") {
    return usageDecisionError(result);
  }

  return new Response(null, { status: 204 });
}

export const POST = withApiErrorBoundary(
  "/v1/goal-understandings/[understandingId]/release",
  releaseSetup,
);
