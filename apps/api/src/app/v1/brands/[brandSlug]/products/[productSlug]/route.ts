import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import {
  brandLanguageQuerySchema,
  brandProductPathParamsSchema,
} from "@/lib/openapi/schemas/brands";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { withBrandKind } from "@/lib/store-brands";
import { getBrandProduct } from "@zoonk/core/brands/directory/get-brand-product";
import { NextResponse } from "next/server";

async function getProduct(
  request: Request,
  context: RouteContext<"/v1/brands/[brandSlug]/products/[productSlug]">,
) {
  const { language } = readQueryParams(request, brandLanguageQuerySchema);
  const { brandSlug, productSlug } = await readPathParams(context, brandProductPathParamsSchema);
  const product = await getBrandProduct({ brandSlug, language, productSlug });

  return product
    ? NextResponse.json(withApiImageUrls({ ...product, brand: withBrandKind(product.brand) }))
    : accessError("notFound");
}

export const GET = withApiErrorBoundary(
  "/v1/brands/[brandSlug]/products/[productSlug]",
  getProduct,
);
