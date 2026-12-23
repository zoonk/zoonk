import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { brandIdPathParamsSchema } from "@/lib/openapi/schemas/brands";
import { readPathParams } from "@/lib/request-input";
import { stopSharingWithCompany } from "@zoonk/core/brands/following/company-sharing";

async function stopSharing(
  _request: Request,
  context: RouteContext<"/v1/me/brands/[brandId]/sharing">,
) {
  const { brandId } = await readPathParams(context, brandIdPathParamsSchema);
  const { status } = await stopSharingWithCompany({ brandId });
  return status === "ready" ? new Response(null, { status: 204 }) : accessError(status);
}

export const DELETE = withApiErrorBoundary("/v1/me/brands/[brandId]/sharing", stopSharing);
