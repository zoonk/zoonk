import { createHash } from "node:crypto";
import { getBaseMapGeometry } from "@zoonk/core/library/activities/base-maps/base-map-view";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ baseMapId: string }> },
) {
  const { baseMapId } = await params;
  const geometry = await getBaseMapGeometry(baseMapId);

  if (!geometry) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Base map not found" } },
      { status: 404 },
    );
  }

  const body = JSON.stringify(geometry);
  const etag = `"${createHash("sha256").update(body).digest("hex")}"`;
  const headers = { "Cache-Control": "public, max-age=86400, s-maxage=86400", ETag: etag };

  const matches = request.headers
    .get("If-None-Match")
    ?.split(",")
    .some((value) => value.trim() === "*" || value.trim().replace(/^W\//u, "") === etag);

  return matches
    ? new Response(null, { headers, status: 304 })
    : new Response(body, { headers: { ...headers, "Content-Type": "application/json" } });
}
