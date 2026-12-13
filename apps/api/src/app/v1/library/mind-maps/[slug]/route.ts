import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { mindMapSlugPathParamsSchema } from "@/lib/openapi/schemas/own-mind-maps";
import { readPathParams } from "@/lib/request-input";
import { getPublicMindMap } from "@zoonk/core/mind-maps/public-mind-maps";
import { NextResponse } from "next/server";

async function getLibraryMindMap(
  _request: Request,
  context: RouteContext<"/v1/library/mind-maps/[slug]">,
) {
  const { slug } = await readPathParams(context, mindMapSlugPathParamsSchema);
  const result = await getPublicMindMap(slug);

  if (result.status === "notFound") {
    return errors.notFound("Mind map not found");
  }

  return NextResponse.json(withApiImageUrls(result.mindMap));
}

export const GET = withApiErrorBoundary("/v1/library/mind-maps/[slug]", getLibraryMindMap);
