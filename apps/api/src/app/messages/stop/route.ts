import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { stopByLink } from "@zoonk/core/schools/messages/stop-by-link";

/**
 * RFC 8058 one-click: a mail app's own "unsubscribe" posts here, and the message's link is the proof. Opening
 * the address changes nothing.
 */
async function stopSchoolMessages(request: Request) {
  const isStopped = await stopByLink(new URL(request.url).searchParams.get("link") ?? "");
  return isStopped ? new Response(null) : errors.notFound();
}

export const POST = withApiErrorBoundary("/messages/stop", stopSchoolMessages);
