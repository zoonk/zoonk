import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { signUpRequiredError } from "@/lib/lesson-player-errors";
import { challengePathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { studySessionError } from "@/lib/study-session-errors";
import { startChallenge } from "@zoonk/core/checkpoints/start-challenge";
import { studyBlockStartInputSchema } from "@zoonk/core/sessions/contract";
import { type NextRequest, NextResponse } from "next/server";

async function startChallengeRoute(
  request: NextRequest,
  context: RouteContext<"/v1/challenges/[planItemId]/starts">,
) {
  const path = await readPathParams(context, challengePathParamsSchema);

  const body = await readBody(request, studyBlockStartInputSchema);

  const result = await startChallenge({ input: body, planItemId: path.planItemId });

  if (result.status === "ready") {
    return NextResponse.json(result.destination);
  }

  if (result.status === "signUpRequired") {
    return signUpRequiredError();
  }

  return result.status === "notToday"
    ? errors.conflict("Finish this phase’s lessons to start the challenge")
    : studySessionError(result);
}

export const POST = withApiErrorBoundary("/v1/challenges/[planItemId]/starts", startChallengeRoute);
