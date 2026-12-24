import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { getTextEventsUrl } from "@zoonk/core/schools/messages/channels/open-channels";
import { isFromTwilio, readTwilioEvent } from "@zoonk/core/schools/messages/channels/text";
import { receiveEvents } from "@zoonk/core/schools/messages/receive-events";

/** Twilio sends an answer to a text, or what became of one. It takes an empty reply as "say nothing back". */
async function receiveTextEvents(request: Request) {
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const { search, searchParams } = new URL(request.url);

  const form = Object.fromEntries(
    [...(await request.formData())].flatMap(([name, value]) =>
      typeof value === "string" ? [[name, value]] : [],
    ),
  );

  const isTheirs =
    authToken !== undefined &&
    isFromTwilio({
      authToken,
      form,
      signature: request.headers.get("x-twilio-signature"),
      url: `${getTextEventsUrl()}${search}`,
    });

  if (!isTheirs) {
    return errors.unauthorized();
  }

  const event = readTwilioEvent({ form, reference: searchParams.get("reference") });
  await receiveEvents(event ? [event] : []);
  return new Response("<Response/>", { headers: { "Content-Type": "text/xml" } });
}

export const POST = withApiErrorBoundary("/messages/text", receiveTextEvents);
