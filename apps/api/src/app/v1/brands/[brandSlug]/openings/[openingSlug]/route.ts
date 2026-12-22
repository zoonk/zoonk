import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import {
  brandLanguageQuerySchema,
  brandOpeningPathParamsSchema,
} from "@/lib/openapi/schemas/brands";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { getBrandOpening } from "@zoonk/core/brands/openings/get-openings";
import { NextResponse } from "next/server";

async function getOpening(
  request: Request,
  context: RouteContext<"/v1/brands/[brandSlug]/openings/[openingSlug]">,
) {
  const { language } = readQueryParams(request, brandLanguageQuerySchema);
  const path = await readPathParams(context, brandOpeningPathParamsSchema);
  const opening = await getBrandOpening({ ...path, language });

  return opening ? NextResponse.json(opening) : accessError("notFound");
}

export const GET = withApiErrorBoundary(
  "/v1/brands/[brandSlug]/openings/[openingSlug]",
  getOpening,
);
