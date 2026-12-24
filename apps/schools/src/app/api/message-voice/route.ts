import { readTheirMessage } from "@zoonk/core/schools/messages/read-their-message";
import { voiceMessage } from "@zoonk/core/schools/messages/voice-message";
import { readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { isSameOriginRequest } from "@zoonk/learner-web/lib/http/is-same-origin-request";
import { httpStatus } from "@zoonk/utils/http-status";
import { z } from "zod";

const sentSchema = z.object({ deliveryId: z.string(), link: z.string().optional() });

/**
 * A message read aloud, for a phone with no voice in its language. A POST, since the first one for some words
 * asks a model for the recording, and a link that's only fetched never does.
 */
export async function POST(request: Request) {
  if (!isSameOriginRequest(request.headers)) {
    return new Response(null, { status: 403 });
  }

  const sent = sentSchema.safeParse(await readJsonBody(request));

  const message = sent.success
    ? await readTheirMessage({ deliveryId: sent.data.deliveryId, link: sent.data.link })
    : null;

  const voice = message && (await voiceMessage(message));

  return voice
    ? new Response(voice, {
        headers: { "Cache-Control": "private, no-store", "Content-Type": "audio/mpeg" },
      })
    : new Response(null, { status: httpStatus.notFound });
}
