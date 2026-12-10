import { withApiErrorBoundary } from "@/lib/api-handler";
import { studyBlockPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { studySessionError } from "@/lib/study-session-errors";
import { sayItListeningInputSchema } from "@zoonk/core/sessions/say-it-contract";
import { answerSayItListening } from "@zoonk/core/sessions/say-it-listening";
import { type NextRequest, NextResponse } from "next/server";

async function createSayItAnswer(
  request: NextRequest,
  context: RouteContext<"/v1/study-sessions/[sessionId]/blocks/[blockId]/say-it-answers">,
) {
  const [body, path] = await Promise.all([
    readBody(request, sayItListeningInputSchema),
    readPathParams(context, studyBlockPathParamsSchema),
  ]);

  const result = await answerSayItListening({ ...path, input: body });

  if (result.status !== "ready") {
    return studySessionError(result);
  }

  return NextResponse.json(result.result);
}

export const POST = withApiErrorBoundary(
  "/v1/study-sessions/[sessionId]/blocks/[blockId]/say-it-answers",
  createSayItAnswer,
);
