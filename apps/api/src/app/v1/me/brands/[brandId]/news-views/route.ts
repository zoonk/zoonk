import { withApiErrorBoundary } from "@/lib/api-handler";
import { newsSeenResponse } from "@/lib/follow-responses";
import { brandIdPathParamsSchema } from "@/lib/openapi/schemas/brands";
import { readPathParams } from "@/lib/request-input";

async function createView(
  _request: Request,
  context: RouteContext<"/v1/me/brands/[brandId]/news-views">,
) {
  const { brandId: id } = await readPathParams(context, brandIdPathParamsSchema);
  return newsSeenResponse({ id, kind: "brand" });
}

export const POST = withApiErrorBoundary("/v1/me/brands/[brandId]/news-views", createView);
