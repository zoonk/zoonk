import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { mindMapCodePathParamsSchema } from "@/lib/openapi/schemas/own-mind-maps";
import { readPathParams } from "@/lib/request-input";
import { getSharedMindMap } from "@zoonk/core/mind-maps/public-mind-maps";
import { NextResponse } from "next/server";

/** Private: a link someone shared must never be cached past the moment they stop sharing it. */
const SHARED_CACHE_CONTROL = "private, no-store";

async function getSharedMap(
  _request: Request,
  context: RouteContext<"/v1/shared/mind-maps/[code]">,
) {
  const { code } = await readPathParams(context, mindMapCodePathParamsSchema);
  const result = await getSharedMindMap(code);

  if (result.status === "notFound") {
    return errors.notFound("Mind map not found");
  }

  return NextResponse.json(result.mindMap, {
    headers: { "Cache-Control": SHARED_CACHE_CONTROL, "X-Robots-Tag": "noindex" },
  });
}

export const GET = withApiErrorBoundary("/v1/shared/mind-maps/[code]", getSharedMap);
