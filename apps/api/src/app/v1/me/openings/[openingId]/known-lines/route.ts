import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { openingIdPathParamsSchema } from "@/lib/openapi/schemas/brands";
import { readPathParams } from "@/lib/request-input";
import { getKnownOpeningLines } from "@zoonk/core/brands/openings/get-known-lines";
import { NextResponse } from "next/server";

async function getKnownLines(
  _request: Request,
  context: RouteContext<"/v1/me/openings/[openingId]/known-lines">,
) {
  const { openingId } = await readPathParams(context, openingIdPathParamsSchema);
  const known = await getKnownOpeningLines({ openingId });

  return known.status === "ready"
    ? NextResponse.json({ lineIds: known.lineIds })
    : accessError(known.status);
}

export const GET = withApiErrorBoundary("/v1/me/openings/[openingId]/known-lines", getKnownLines);
