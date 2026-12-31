import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { brandRequestPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { toStoreRequest } from "@/lib/store-brand-requests";
import { getOldRequest } from "@zoonk/core/brands/lessons/old-app-request";
import { type NextRequest, NextResponse } from "next/server";

async function readRequest(
  _request: NextRequest,
  context: RouteContext<"/v1/brand-requests/[requestId]">,
) {
  const { requestId } = await readPathParams(context, brandRequestPathParamsSchema);
  const kept = await getOldRequest(requestId);

  return kept.status === "ready"
    ? NextResponse.json(toStoreRequest(kept.request))
    : accessError(kept.status);
}

export const GET = withApiErrorBoundary("/v1/brand-requests/[requestId]", readRequest);
