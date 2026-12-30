import { withApiErrorBoundary } from "@/lib/api-handler";
import { newsSeenResponse } from "@/lib/follow-responses";
import { productIdPathParamsSchema } from "@/lib/openapi/schemas/brands";
import { readPathParams } from "@/lib/request-input";

async function createView(
  _request: Request,
  context: RouteContext<"/v1/me/products/[productId]/news-views">,
) {
  const { productId: id } = await readPathParams(context, productIdPathParamsSchema);
  return newsSeenResponse({ id, kind: "product" });
}

export const POST = withApiErrorBoundary("/v1/me/products/[productId]/news-views", createView);
