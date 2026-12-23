import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { brandRequestPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { getBrandRequest } from "@zoonk/core/brands/problems/get-brand-request";
import { type NextRequest, NextResponse } from "next/server";

async function readRequest(
  _request: NextRequest,
  context: RouteContext<"/v1/brand-requests/[requestId]">,
) {
  const { requestId } = await readPathParams(context, brandRequestPathParamsSchema);
  const result = await getBrandRequest({ requestId });

  return result.status === "ready" ? NextResponse.json(result.request) : accessError(result.status);
}

export const GET = withApiErrorBoundary("/v1/brand-requests/[requestId]", readRequest);
