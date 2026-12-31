import { accessError, httpStatus, materialUnavailableError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { brandRequestInputSchema } from "@/lib/openapi/schemas/brand-requests";
import { brandPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { toStoreRequest } from "@/lib/store-brand-requests";
import { keepOldRequest } from "@zoonk/core/brands/lessons/old-app-request";
import { type NextRequest, NextResponse } from "next/server";

async function createBrandRequest(
  request: NextRequest,
  context: RouteContext<"/v1/brands/[brandSlug]/requests">,
) {
  const [{ language, sourceIds, words }, { brandSlug }] = await Promise.all([
    readBody(request, brandRequestInputSchema),
    readPathParams(context, brandPathParamsSchema),
  ]);

  if (!words) {
    return materialUnavailableError(sourceIds ?? []);
  }

  const kept = await keepOldRequest({ brandSlug, language, words });

  return kept.status === "ready"
    ? NextResponse.json(toStoreRequest(kept.request), { status: httpStatus.created })
    : accessError(kept.status);
}

export const POST = withApiErrorBoundary("/v1/brands/[brandSlug]/requests", createBrandRequest);
