import { readSharedMindMapImage } from "@zoonk/core/mind-maps/public-mind-maps";
import { type NextRequest } from "next/server";

/**
 * A shared private map's picture, read through its code every time and never stored by a cache:
 * once sharing stops, the link's picture, thumbnail and download stop too.
 */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/[lang]/m/[code]/image">,
) {
  const { code } = await params;
  const size = request.nextUrl.searchParams.get("size") === "thumbnail" ? "thumbnail" : "full";

  const image = await readSharedMindMapImage({
    code,
    ifNoneMatch: request.headers.get("if-none-match"),
    size,
  });

  const headers = { "Cache-Control": "private, no-cache" };

  if (image.status === "notFound") {
    return new Response(null, { headers: { "Cache-Control": "no-store" }, status: 404 });
  }

  if (image.status === "notModified") {
    return new Response(null, { headers: { ...headers, ETag: image.etag }, status: 304 });
  }

  return new Response(image.stream, {
    headers: {
      ...headers,
      "Content-Type": image.contentType,
      ETag: image.etag,
      ...(request.nextUrl.searchParams.has("download") && {
        "Content-Disposition": 'attachment; filename="mind-map.webp"',
      }),
      "X-Robots-Tag": "noindex",
    },
  });
}
