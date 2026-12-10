import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { mindMapSlugPathParamsSchema } from "@/lib/openapi/schemas/own-mind-maps";
import { readPathParams } from "@/lib/request-input";
import { savePublicMindMap } from "@zoonk/core/mind-maps/change-own-mind-maps";
import { NextResponse } from "next/server";

async function saveLibraryMindMap(
  _request: Request,
  context: RouteContext<"/v1/library/mind-maps/[slug]/save">,
) {
  const { slug } = await readPathParams(context, mindMapSlugPathParamsSchema);
  const result = await savePublicMindMap(slug);

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status !== "ready") {
    return errors.notFound("Mind map not found");
  }

  return NextResponse.json(withApiImageUrls({ mindMap: result.mindMap }));
}

export const POST = withApiErrorBoundary("/v1/library/mind-maps/[slug]/save", saveLibraryMindMap);
