import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { brandPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { listBrandOpenings } from "@zoonk/core/brands/openings/get-openings";
import { NextResponse } from "next/server";

async function listOpenings(
  _request: Request,
  context: RouteContext<"/v1/brands/[brandSlug]/openings">,
) {
  const { brandSlug } = await readPathParams(context, brandPathParamsSchema);
  const openings = await listBrandOpenings(brandSlug);

  return openings ? NextResponse.json({ openings }) : accessError("notFound");
}

export const GET = withApiErrorBoundary("/v1/brands/[brandSlug]/openings", listOpenings);
