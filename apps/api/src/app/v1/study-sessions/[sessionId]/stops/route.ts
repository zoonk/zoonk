import { withApiErrorBoundary } from "@/lib/api-handler";
import { studySessionPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { showsMapReview } from "@/lib/study-client-features";
import { studySessionError } from "@/lib/study-session-errors";
import { serializeStudySessionSummary } from "@/lib/study-session-serializers";
import { studySessionTimeZoneInputSchema } from "@zoonk/core/sessions/contract";
import { stopStudySession } from "@zoonk/core/sessions/stop-study-session";
import { type NextRequest, NextResponse } from "next/server";

async function createStop(
  request: NextRequest,
  context: RouteContext<"/v1/study-sessions/[sessionId]/stops">,
) {
  const [body, path] = await Promise.all([
    readBody(request, studySessionTimeZoneInputSchema),
    readPathParams(context, studySessionPathParamsSchema),
  ]);

  const result = await stopStudySession({
    input: body,
    sessionId: path.sessionId,
    showsMapReview: showsMapReview(request),
  });

  if (result.status !== "ready") {
    return studySessionError(result);
  }

  return NextResponse.json(serializeStudySessionSummary(result.summary));
}

export const POST = withApiErrorBoundary(createStop);
