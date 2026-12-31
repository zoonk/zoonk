import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { brandLanguageQuerySchema } from "@/lib/openapi/schemas/brands";
import { brandPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { toStoreProfile } from "@/lib/store-brands";
import { getBrandProfile } from "@zoonk/core/brands/directory/get-brand-profile";
import { NextResponse } from "next/server";

async function getBrand(request: Request, context: RouteContext<"/v1/brands/[brandSlug]">) {
  const { language } = readQueryParams(request, brandLanguageQuerySchema);
  const { brandSlug } = await readPathParams(context, brandPathParamsSchema);
  const brand = await getBrandProfile({ brandSlug, language });

  return brand
    ? NextResponse.json(withApiImageUrls(toStoreProfile(brand)))
    : accessError("notFound");
}

export const GET = withApiErrorBoundary("/v1/brands/[brandSlug]", getBrand);
