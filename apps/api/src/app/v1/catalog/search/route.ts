import { withApiErrorBoundary } from "@/lib/api-handler";
import { toCatalogSearchResponse } from "@/lib/catalog-responses";
import { catalogSearchQuerySchema } from "@/lib/openapi/schemas/catalog-resources";
import { readQueryParams } from "@/lib/request-input";
import { searchBrandsAndProducts } from "@zoonk/core/brands/directory/list-brands";
import { searchCatalog } from "@zoonk/core/catalog/search-catalog";
import { NextResponse } from "next/server";

/** Of each: enough to find the one someone means, above the courses that match the same words. */
const BRAND_RESULTS = 3;

async function getCatalogSearch(request: Request) {
  const parsed = readQueryParams(request, catalogSearchQuerySchema);

  const [catalog, brands] = await Promise.all([
    searchCatalog(parsed),
    searchBrandsAndProducts({ ...parsed, limit: BRAND_RESULTS }),
  ]);

  return NextResponse.json(toCatalogSearchResponse({ ...catalog, ...brands }));
}

export const GET = withApiErrorBoundary("/v1/catalog/search", getCatalogSearch);
