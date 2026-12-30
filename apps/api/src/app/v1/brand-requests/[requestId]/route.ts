import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { brandRequestPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { toStoreRequest } from "@/lib/store-brand-requests";
import { getCompanyAsk } from "@zoonk/core/brands/lessons/get-company-ask";
import { type NextRequest, NextResponse } from "next/server";

async function readRequest(
  _request: NextRequest,
  context: RouteContext<"/v1/brand-requests/[requestId]">,
) {
  const { requestId } = await readPathParams(context, brandRequestPathParamsSchema);
  const result = await getCompanyAsk({ askId: requestId });

  return result.status === "ready"
    ? NextResponse.json(toStoreRequest(result.ask))
    : accessError(result.status);
}

export const GET = withApiErrorBoundary("/v1/brand-requests/[requestId]", readRequest);
