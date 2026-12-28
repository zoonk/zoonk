import { withApiErrorBoundary } from "@/lib/api-handler";
import { followResponse, readFollowResponse, unfollowResponse } from "@/lib/follow-responses";
import { brandIdPathParamsSchema } from "@/lib/openapi/schemas/brands";
import { readPathParams } from "@/lib/request-input";

type Context = RouteContext<"/v1/me/brands/[brandId]/follow">;

async function readTarget(context: Context) {
  const { brandId: id } = await readPathParams(context, brandIdPathParamsSchema);
  return { id, kind: "brand" as const };
}

export const GET = withApiErrorBoundary(
  "/v1/me/brands/[brandId]/follow",
  async (_request: Request, context: Context) => readFollowResponse(await readTarget(context)),
);

export const PUT = withApiErrorBoundary(
  "/v1/me/brands/[brandId]/follow",
  async (request: Request, context: Context) => followResponse(request, await readTarget(context)),
);

export const DELETE = withApiErrorBoundary(
  "/v1/me/brands/[brandId]/follow",
  async (_request: Request, context: Context) => unfollowResponse(await readTarget(context)),
);
