import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { brandLanguageQuerySchema } from "@/lib/openapi/schemas/brands";
import { readQueryParams } from "@/lib/request-input";
import { getTodayBrandNews } from "@zoonk/core/brands/following/list-followed-brands";
import { getSession } from "@zoonk/core/users/get-session";
import { NextResponse } from "next/server";

async function getNews(request: Request) {
  const query = readQueryParams(request, brandLanguageQuerySchema);

  if (!(await getSession())) {
    return accessError("unauthorized");
  }

  return NextResponse.json(withApiImageUrls({ brand: await getTodayBrandNews(query) }));
}

export const GET = withApiErrorBoundary("/v1/me/brands/news", getNews);
