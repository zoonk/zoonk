import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { isFromWhatsApp, readWhatsAppEvents } from "@zoonk/core/schools/messages/channels/whatsapp";
import { receiveEvents } from "@zoonk/core/schools/messages/receive-events";
import { matchesSharedSecret } from "@zoonk/utils/shared-secret";

/** Meta asks this once, when the address is written in its settings, and wants its own number back. */
function confirmAddress(request: Request) {
  const { searchParams } = new URL(request.url);

  return matchesSharedSecret(
    process.env.WHATSAPP_VERIFY_TOKEN,
    searchParams.get("hub.verify_token"),
  )
    ? new Response(searchParams.get("hub.challenge"), { headers: { "Content-Type": "text/plain" } })
    : errors.unauthorized();
}

async function receiveWhatsAppEvents(request: Request) {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  const body = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  if (!appSecret || !isFromWhatsApp({ appSecret, body, signature })) {
    return errors.unauthorized();
  }

  await receiveEvents(readWhatsAppEvents(JSON.parse(body)));
  return new Response(null);
}

export const GET = withApiErrorBoundary("/messages/whatsapp", confirmAddress);
export const POST = withApiErrorBoundary("/messages/whatsapp", receiveWhatsAppEvents);
