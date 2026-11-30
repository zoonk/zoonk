import { withApiErrorBoundary } from "@/lib/api-handler";
import { examError } from "@/lib/exam-errors";
import { signUpRequiredError } from "@/lib/lesson-player-errors";
import { studyBlockPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { showsMapReview } from "@/lib/study-client-features";
import { studySessionError } from "@/lib/study-session-errors";
import { studyBlockStartInputSchema } from "@zoonk/core/sessions/contract";
import { startStudyBlock } from "@zoonk/core/sessions/start-study-block";
import { type NextRequest, NextResponse } from "next/server";

async function createStart(
  request: NextRequest,
  context: RouteContext<"/v1/study-sessions/[sessionId]/blocks/[blockId]/starts">,
) {
  const [body, path] = await Promise.all([
    readBody(request, studyBlockStartInputSchema),
    readPathParams(context, studyBlockPathParamsSchema),
  ]);

  const result = await startStudyBlock({
    ...path,
    input: body,
    showsMapReview: showsMapReview(request),
  });

  if (result.status === "preparing") {
    return NextResponse.json({ status: result.status }, { status: 202 });
  }

  if (result.status === "needsChoice") {
    return examError(result);
  }

  if (result.status === "signUpRequired") {
    return signUpRequiredError();
  }

  if (result.status !== "ready") {
    return studySessionError(result);
  }

  return NextResponse.json(result.block);
}

export const POST = withApiErrorBoundary(createStart);
