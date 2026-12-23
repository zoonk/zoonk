import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { brandLanguageQuerySchema } from "@/lib/openapi/schemas/brands";
import { readQueryParams } from "@/lib/request-input";
import { listFollowedBrands } from "@zoonk/core/brands/following/list-followed-brands";
import { NextResponse } from "next/server";

async function listBrands(request: Request) {
  const result = await listFollowedBrands(readQueryParams(request, brandLanguageQuerySchema));

  if (result.status !== "ready") {
    return accessError(result.status);
  }

  const { following, more } = result;
  return NextResponse.json(withApiImageUrls({ following, more }));
}

export const GET = withApiErrorBoundary("/v1/me/brands", listBrands);
