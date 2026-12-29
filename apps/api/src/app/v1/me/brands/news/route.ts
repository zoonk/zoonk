import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { brandLanguageQuerySchema } from "@/lib/openapi/schemas/brands";
import { readQueryParams } from "@/lib/request-input";
import { withBrandKind } from "@/lib/store-brands";
import { getTodayBrandNews } from "@zoonk/core/brands/following/list-followed-brands";
import { getSession } from "@zoonk/core/users/get-session";
import { NextResponse } from "next/server";

async function getNews(request: Request) {
  const query = readQueryParams(request, brandLanguageQuerySchema);

  if (!(await getSession())) {
    return accessError("unauthorized");
  }

  const brand = await getTodayBrandNews(query);
  return NextResponse.json(withApiImageUrls({ brand: brand && withBrandKind(brand) }));
}

export const GET = withApiErrorBoundary("/v1/me/brands/news", getNews);
