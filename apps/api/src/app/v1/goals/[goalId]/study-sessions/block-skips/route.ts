import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { showsMapReview } from "@/lib/study-client-features";
import { studySessionError } from "@/lib/study-session-errors";
import { setStudyBlockSkipped } from "@zoonk/core/sessions/set-study-block-skipped";
import { setStudyBlockSkippedBodySchema } from "@zoonk/core/sessions/set-study-block-skipped-contract";
import { type NextRequest, NextResponse } from "next/server";

async function setBlockSkipped(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/study-sessions/block-skips">,
) {
  const [body, { goalId }] = await Promise.all([
    readBody(request, setStudyBlockSkippedBodySchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const { shownDate, skipRevision, skipped, target, timeZone } = body;

  const result = await setStudyBlockSkipped({
    showsMapReview: showsMapReview(request),
    skipRevision,
    skipped,
    target: { ...target, goalId, shownDate },
    timeZone,
  });

  if (result.status === "unauthorized" || result.status === "notFound") {
    return studySessionError(result);
  }

  return NextResponse.json(result);
}

export const POST = withApiErrorBoundary(setBlockSkipped);
