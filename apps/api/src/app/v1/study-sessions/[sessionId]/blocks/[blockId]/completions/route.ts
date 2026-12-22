import { withApiErrorBoundary } from "@/lib/api-handler";
import { studyBlockPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams, readQueryParams } from "@/lib/request-input";
import { studySessionError } from "@/lib/study-session-errors";
import { serializeStudyBlockCompletion } from "@zoonk/core/sessions/completion-contract";
import {
  studyBlockCompletionInputSchema,
  studySessionTimeZoneInputSchema,
} from "@zoonk/core/sessions/contract";
import { finishStudyBlock } from "@zoonk/core/sessions/finish-study-block";
import { getStudyBlockStory } from "@zoonk/core/sessions/get-study-block-story";
import { type NextRequest, NextResponse } from "next/server";

async function createCompletion(
  request: NextRequest,
  context: RouteContext<"/v1/study-sessions/[sessionId]/blocks/[blockId]/completions">,
) {
  const [body, path] = await Promise.all([
    readBody(request, studyBlockCompletionInputSchema),
    readPathParams(context, studyBlockPathParamsSchema),
  ]);

  const result = await finishStudyBlock({ ...path, input: body, showsMapReview: true });

  if (result.status !== "ready") {
    return studySessionError(result);
  }

  return NextResponse.json(serializeStudyBlockCompletion(result.completion));
}

export const POST = withApiErrorBoundary(
  "/v1/study-sessions/[sessionId]/blocks/[blockId]/completions",
  createCompletion,
);

async function readStory(
  request: NextRequest,
  context: RouteContext<"/v1/study-sessions/[sessionId]/blocks/[blockId]/completions">,
) {
  const path = await readPathParams(context, studyBlockPathParamsSchema);
  const query = readQueryParams(request, studySessionTimeZoneInputSchema);
  const outcome = await getStudyBlockStory({ ...path, ...query });

  return outcome.status === "ready" ? NextResponse.json(outcome.story) : studySessionError(outcome);
}

export const GET = withApiErrorBoundary(
  "/v1/study-sessions/[sessionId]/blocks/[blockId]/completions",
  readStory,
);
