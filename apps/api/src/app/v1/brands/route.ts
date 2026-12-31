import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { brandListQuerySchema } from "@/lib/openapi/schemas/brands";
import { createPaginatedResponse, decodeCursor } from "@/lib/pagination";
import { readQueryParams } from "@/lib/request-input";
import { withBrandKind } from "@/lib/store-brands";
import { searchBrands, toSummary } from "@zoonk/core/brands/directory/list-brands";
import { NextResponse } from "next/server";

async function listBrands(request: Request) {
  const { cursor, language, limit, query } = readQueryParams(request, brandListQuerySchema);
  const offset = cursor ? decodeCursor(cursor) : 0;

  if (offset === null) {
    return errors.badRequest("Invalid pagination cursor");
  }

  const brands = await searchBrands({ language, query });

  return NextResponse.json(
    withApiImageUrls(
      createPaginatedResponse({
        hasMore: brands.length > offset + limit,
        items: brands.slice(offset, offset + limit).map((brand) => withBrandKind(toSummary(brand))),
        offset,
      }),
    ),
  );
}

export const GET = withApiErrorBoundary("/v1/brands", listBrands);
