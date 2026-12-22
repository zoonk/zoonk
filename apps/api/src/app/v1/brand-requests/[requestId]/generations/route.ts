import { accessError, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBrandRequest } from "@/lib/brand-requests";
import { usageDecisionError } from "@/lib/lesson-player-errors";
import { brandRequestPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { retryBrandRequest } from "@zoonk/core/brands/problems/get-brand-request";
import { type NextRequest, NextResponse } from "next/server";

async function createBrandRequestGeneration(
  _request: NextRequest,
  context: RouteContext<"/v1/brand-requests/[requestId]/generations">,
) {
  const { requestId } = await readPathParams(context, brandRequestPathParamsSchema);
  const result = await retryBrandRequest({ requestId });

  if (result.status === "notFound" || result.status === "unauthorized") {
    return accessError(result.status);
  }

  if (!("request" in result)) {
    return usageDecisionError(result);
  }

  return result.status === "read"
    ? NextResponse.json(result.request)
    : NextResponse.json(await readBrandRequest(result.request), { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary(
  "/v1/brand-requests/[requestId]/generations",
  createBrandRequestGeneration,
);
