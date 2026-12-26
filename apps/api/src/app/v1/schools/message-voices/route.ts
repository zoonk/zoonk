import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { messageVoiceRequestSchema } from "@/lib/schools/file-requests";
import { readTheirMessage } from "@zoonk/core/schools/messages/read-their-message";
import { voiceMessage } from "@zoonk/core/schools/messages/voice-message";
import { MESSAGE_LINK_HEADER } from "@zoonk/core/schools/sessions/message-link-header";
import { type NextRequest } from "next/server";

/** A POST, since the first one for some words asks a model for the recording. */
async function createMessageVoice(request: NextRequest) {
  const { deliveryId } = await readBody(request, messageVoiceRequestSchema);

  const message = await readTheirMessage({
    deliveryId,
    link: request.headers.get(MESSAGE_LINK_HEADER),
  });

  const voice = message && (await voiceMessage(message));

  return voice
    ? new Response(voice, {
        headers: { "Cache-Control": "private, no-store", "Content-Type": "audio/mpeg" },
      })
    : errors.notFound();
}

export const POST = withApiErrorBoundary("/v1/schools/message-voices", createMessageVoice);
