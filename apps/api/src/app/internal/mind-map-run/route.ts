import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { findActiveMapRun } from "@/workflows/mind-maps/read-map-run";
import { FOLLOW_UP_SECRET_HEADER } from "@zoonk/core/follow-ups/follow-up-contract";
import { mapRunSchema } from "@zoonk/core/mind-maps/map-run";
import { matchesSharedSecret } from "@zoonk/utils/shared-secret";
import { NextResponse } from "next/server";

async function readMapRun(request: Request) {
  if (
    !matchesSharedSecret(
      process.env.APP_FOLLOW_UP_SECRET,
      request.headers.get(FOLLOW_UP_SECRET_HEADER),
    )
  ) {
    return errors.unauthorized();
  }

  const map = await readBody(request, mapRunSchema);
  return NextResponse.json(await findActiveMapRun(map));
}

export const POST = withApiErrorBoundary("/internal/mind-map-run", readMapRun);
