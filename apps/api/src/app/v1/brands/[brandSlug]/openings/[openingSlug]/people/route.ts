import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { brandOpeningPathParamsSchema } from "@/lib/openapi/schemas/brands";
import { readPathParams } from "@/lib/request-input";
import { listOpeningPeople } from "@zoonk/core/people/public/list-people";
import { withoutHidden } from "@zoonk/core/people/safety/hidden-people";
import { NextResponse } from "next/server";

async function listPeople(
  _request: Request,
  context: RouteContext<"/v1/brands/[brandSlug]/openings/[openingSlug]/people">,
) {
  const path = await readPathParams(context, brandOpeningPathParamsSchema);
  const people = await withoutHidden(await listOpeningPeople(path));
  return NextResponse.json(withApiImageUrls({ people }));
}

export const GET = withApiErrorBoundary(
  "/v1/brands/[brandSlug]/openings/[openingSlug]/people",
  listPeople,
);
