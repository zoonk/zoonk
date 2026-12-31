import { withApiErrorBoundary } from "@/lib/api-handler";
import { answerPendingError } from "@/lib/lesson-player-errors";
import { studyBlockPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { studySessionError } from "@/lib/study-session-errors";
import { answerBlockScreen } from "@zoonk/core/sessions/answer-block-screen";
import { blockScreenAnswerInputSchema } from "@zoonk/core/sessions/block-screen-contract";
import { type NextRequest, NextResponse } from "next/server";

async function createScreenAnswer(
  request: NextRequest,
  context: RouteContext<"/v1/study-sessions/[sessionId]/blocks/[blockId]/screen-answers">,
) {
  const [body, path] = await Promise.all([
    readBody(request, blockScreenAnswerInputSchema),
    readPathParams(context, studyBlockPathParamsSchema),
  ]);

  const result = await answerBlockScreen({ ...path, input: body });

  if (result.status === "ready") {
    return NextResponse.json(result.result);
  }

  return result.status === "retryable"
    ? answerPendingError()
    : studySessionError({ status: result.status });
}

export const POST = withApiErrorBoundary(
  "/v1/study-sessions/[sessionId]/blocks/[blockId]/screen-answers",
  createScreenAnswer,
);
