import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { brandPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { companyPeopleQuerySchema } from "@/lib/openapi/schemas/people";
import { peoplePageResponse } from "@/lib/people/people-page";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { listCompanyPeople, searchCompanyPeople } from "@zoonk/core/people/public/list-people";
import { withoutHidden } from "@zoonk/core/people/safety/hidden-people";
import { NextResponse } from "next/server";

const LAST_PAGE = { hasMore: false, nextCursor: null };

async function listPeople(
  request: Request,
  context: RouteContext<"/v1/brands/[brandSlug]/people">,
) {
  const { cursor, query } = readQueryParams(request, companyPeopleQuerySchema);
  const { brandSlug } = await readPathParams(context, brandPathParamsSchema);

  if (query) {
    const data = await withoutHidden(await searchCompanyPeople({ brandSlug, query }));
    return NextResponse.json(withApiImageUrls({ data, pagination: LAST_PAGE }));
  }

  return peoplePageResponse({ cursor, readPage: (page) => listCompanyPeople({ brandSlug, page }) });
}

export const GET = withApiErrorBoundary("/v1/brands/[brandSlug]/people", listPeople);
