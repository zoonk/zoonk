import { withApiErrorBoundary } from "@/lib/api-handler";
import { studySessionPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { showsMapReview } from "@/lib/study-client-features";
import { studySessionError } from "@/lib/study-session-errors";
import { serializeStudySessionSummary } from "@/lib/study-session-serializers";
import { studySessionTimeZoneInputSchema } from "@zoonk/core/sessions/contract";
import { getStudySessionSummary } from "@zoonk/core/sessions/get-study-session-summary";
import { NextResponse } from "next/server";

async function getSummary(
  request: Request,
  context: RouteContext<"/v1/study-sessions/[sessionId]/summary">,
) {
  const path = await readPathParams(context, studySessionPathParamsSchema);

  const query = readQueryParams(request, studySessionTimeZoneInputSchema);

  const result = await getStudySessionSummary({
    input: query,
    sessionId: path.sessionId,
    showsMapReview: showsMapReview(request),
  });

  if (result.status !== "ready") {
    return studySessionError(result);
  }

  return NextResponse.json(serializeStudySessionSummary(result.summary));
}

export const GET = withApiErrorBoundary(getSummary);
