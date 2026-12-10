import { withApiErrorBoundary } from "@/lib/api-handler";
import { challengeResponseSchema } from "@/lib/openapi/schemas/checkpoints";
import { challengePathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { studySessionError } from "@/lib/study-session-errors";
import { getChallenge } from "@zoonk/core/checkpoints/get-challenge";
import { studySessionTimeZoneInputSchema } from "@zoonk/core/sessions/contract";
import { NextResponse } from "next/server";

async function getChallengeRoute(
  request: Request,
  context: RouteContext<"/v1/challenges/[planItemId]">,
) {
  const path = await readPathParams(context, challengePathParamsSchema);

  const query = readQueryParams(request, studySessionTimeZoneInputSchema);

  const result = await getChallenge({ input: query, planItemId: path.planItemId });

  if (result.status !== "ready") {
    return studySessionError(result);
  }

  return NextResponse.json(challengeResponseSchema.parse(result.challenge));
}

export const GET = withApiErrorBoundary("/v1/challenges/[planItemId]", getChallengeRoute);
