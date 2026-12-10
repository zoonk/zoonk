import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import {
  mindMapCodePathParamsSchema,
  sharedMindMapImageQuerySchema,
} from "@/lib/openapi/schemas/own-mind-maps";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { readSharedMindMapImage } from "@zoonk/core/mind-maps/public-mind-maps";
import { mediaResponse } from "@zoonk/utils/media-response";
import { type NextRequest } from "next/server";

/** Revalidated on every view, so a link that stopped being shared stops showing its picture. */
const SHARED_IMAGE_CACHE_CONTROL = "private, no-cache";

async function getSharedMapImage(
  request: NextRequest,
  context: RouteContext<"/v1/shared/mind-maps/[code]/image">,
) {
  const { code } = await readPathParams(context, mindMapCodePathParamsSchema);
  const { download, size } = readQueryParams(request, sharedMindMapImageQuerySchema);

  const image = await readSharedMindMapImage({
    code,
    ifNoneMatch: request.headers.get("if-none-match"),
    size,
  });

  if (image.status === "notFound") {
    return errors.notFound("Mind map not found");
  }

  const headers = {
    "Cache-Control": SHARED_IMAGE_CACHE_CONTROL,
    ETag: image.etag,
    "X-Robots-Tag": "noindex",
  };

  if (image.status === "notModified") {
    return new Response(null, { headers, status: 304 });
  }

  return mediaResponse({
    contentType: image.contentType,
    headers: {
      ...headers,
      ...(download === "true" && { "Content-Disposition": 'attachment; filename="mind-map.webp"' }),
      "X-Content-Type-Options": "nosniff",
    },
    range: null,
    stream: image.stream,
  });
}

export const GET = withApiErrorBoundary("/v1/shared/mind-maps/[code]/image", getSharedMapImage);
