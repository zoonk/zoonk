import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { brandLanguageQuerySchema } from "@/lib/openapi/schemas/brands";
import { readQueryParams } from "@/lib/request-input";
import { withBrandKind } from "@/lib/store-brands";
import { listFollowedBrands } from "@zoonk/core/brands/following/list-followed-brands";
import { NextResponse } from "next/server";

async function listBrands(request: Request) {
  const result = await listFollowedBrands(readQueryParams(request, brandLanguageQuerySchema));

  if (result.status !== "ready") {
    return accessError(result.status);
  }

  const { following, more, products } = result;

  return NextResponse.json(
    withApiImageUrls({
      following: following.map((brand) => withBrandKind(brand)),
      more: more.map((brand) => withBrandKind(brand)),
      products: products.map((product) => ({ ...product, brand: withBrandKind(product.brand) })),
    }),
  );
}

export const GET = withApiErrorBoundary("/v1/me/brands", listBrands);
