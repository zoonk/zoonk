import { createErrorResponse, errors, serverErrorCausedBy } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { toApiImageUrl } from "@/lib/file-urls";
import { usageDecisionError } from "@/lib/lesson-player-errors";
import {
  speechClipRequestSchema,
  speechClipResponseSchema,
} from "@/lib/openapi/schemas/speech-clips";
import { readBody } from "@/lib/request-input";
import { requestSpeechClip } from "@zoonk/core/audio/request-speech-clip";
import { httpStatus } from "@zoonk/utils/http-status";
import { type NextRequest, NextResponse } from "next/server";

async function postSpeechClip(request: NextRequest) {
  const body = await readBody(request, speechClipRequestSchema);

  const result = await requestSpeechClip(body);

  if (result.status === "ready") {
    return NextResponse.json(
      speechClipResponseSchema.parse({ ...result.clip, url: toApiImageUrl(result.clip.url) }),
    );
  }

  if (result.status === "invalid") {
    return errors.badRequest("There's no voice for this language or text");
  }

  if (result.status === "failed") {
    return serverErrorCausedBy(
      createErrorResponse({
        code: "SPEECH_UNAVAILABLE",
        message: "No voice could read this text this time",
        status: httpStatus.serviceUnavailable,
      }),
      result.error,
    );
  }

  return usageDecisionError(result);
}

export const POST = withApiErrorBoundary("/v1/speech-clips", postSpeechClip);
