import { withApiErrorBoundary } from "@/lib/api-handler";
import { brandProductPathParamsSchema } from "@/lib/openapi/schemas/brands";
import { peoplePageQuerySchema } from "@/lib/openapi/schemas/people";
import { peoplePageResponse } from "@/lib/people/people-page";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { listProductPeople } from "@zoonk/core/people/public/list-people";

async function listPeople(
  request: Request,
  context: RouteContext<"/v1/brands/[brandSlug]/products/[productSlug]/people">,
) {
  const { cursor } = readQueryParams(request, peoplePageQuerySchema);
  const path = await readPathParams(context, brandProductPathParamsSchema);
  return peoplePageResponse({ cursor, readPage: (page) => listProductPeople({ ...path, page }) });
}

export const GET = withApiErrorBoundary(
  "/v1/brands/[brandSlug]/products/[productSlug]/people",
  listPeople,
);
