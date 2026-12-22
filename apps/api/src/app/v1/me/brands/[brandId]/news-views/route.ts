import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { brandIdPathParamsSchema } from "@/lib/openapi/schemas/brands";
import { readPathParams } from "@/lib/request-input";
import { markBrandNewsSeen } from "@zoonk/core/brands/following/follow-brand";

async function createView(
  _request: Request,
  context: RouteContext<"/v1/me/brands/[brandId]/news-views">,
) {
  const { brandId } = await readPathParams(context, brandIdPathParamsSchema);
  const { status } = await markBrandNewsSeen({ brandId });

  if (status === "ready") {
    return new Response(null, { status: 204 });
  }

  return accessError(status === "unauthorized" ? status : "notFound");
}

export const POST = withApiErrorBoundary("/v1/me/brands/[brandId]/news-views", createView);
