import { readDisputedTakeRecordingForAdmin } from "@zoonk/core/spoken-takes/disputed-takes-admin";
import { mediaResponse } from "@zoonk/utils/media-response";

/** A learner's voice: never kept by the browser, a proxy or the CDN. */
const PRIVATE = "private, no-store";

/** Plays a disputed recording for the signed-in staff session; core refuses anyone else and a take past its 90 days. */
export async function GET(
  request: Request,
  { params }: RouteContext<"/feedback/recordings/[id]/audio">,
) {
  const { id } = await params;
  const result = await readDisputedTakeRecordingForAdmin(id);

  if (result.status !== "ready") {
    return new Response(null, { headers: { "cache-control": PRIVATE }, status: 404 });
  }

  return mediaResponse({
    body: await new Response(result.stream).bytes(),
    contentType: result.contentType,
    headers: { "cache-control": PRIVATE, "x-content-type-options": "nosniff" },
    range: request.headers.get("range"),
  });
}
