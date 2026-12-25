import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { isFromOurApps } from "@/lib/own-apps";
import { readBody } from "@/lib/request-input";
import { findActiveMapRun } from "@/workflows/mind-maps/read-map-run";
import { mapRunSchema } from "@zoonk/core/mind-maps/map-run";
import { NextResponse } from "next/server";

async function readMapRun(request: Request) {
  if (!isFromOurApps(request)) {
    return errors.unauthorized();
  }

  const map = await readBody(request, mapRunSchema);
  return NextResponse.json(await findActiveMapRun(map));
}

export const POST = withApiErrorBoundary("/internal/mind-map-run", readMapRun);
