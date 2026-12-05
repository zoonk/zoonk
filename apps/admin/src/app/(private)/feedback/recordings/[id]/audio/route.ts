import { readDisputedTakeRecordingForAdmin } from "@zoonk/core/spoken-takes/disputed-takes-admin";

/** A learner's voice: never kept by the browser, a proxy or the CDN. */
const PRIVATE = "private, no-store";

/** Streams a disputed recording to the signed-in staff session; core refuses anyone else and a take past its 90 days. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/feedback/recordings/[id]/audio">,
) {
  const { id } = await params;
  const result = await readDisputedTakeRecordingForAdmin(id);

  if (result.status !== "ready") {
    return new Response(null, { headers: { "cache-control": PRIVATE }, status: 404 });
  }

  return new Response(result.stream, {
    headers: {
      "cache-control": PRIVATE,
      "content-type": result.contentType,
      "x-content-type-options": "nosniff",
    },
  });
}
