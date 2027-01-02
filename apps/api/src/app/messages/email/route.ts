import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { isFromMailer, readEmailEvents } from "@zoonk/core/schools/messages/channels/email";
import { receiveEvents } from "@zoonk/core/schools/messages/receive-events";

/**
 * ZeptoMail says what became of a school's emails: they arrived, came back or were called spam. Without its key
 * nothing is believed.
 */
async function receiveEmailEvents(request: Request) {
  const key = process.env.MAILER_WEBHOOK_KEY;
  const body = await request.text();
  const signature = request.headers.get("producer-signature");

  if (!key || !isFromMailer({ body, key, now: new Date(), signature })) {
    return errors.unauthorized();
  }

  await receiveEvents(readEmailEvents(JSON.parse(body)));
  return new Response(null);
}

export const POST = withApiErrorBoundary("/messages/email", receiveEmailEvents);
