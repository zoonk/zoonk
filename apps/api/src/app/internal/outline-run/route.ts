import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { isFromOurApps } from "@/lib/own-apps";
import { readBody } from "@/lib/request-input";
import { isOutlining } from "@/workflows/courses/read-outline-run";
import { outlineRunSchema } from "@zoonk/core/lookahead/outline-run";
import { NextResponse } from "next/server";

async function readOutlineRun(request: Request) {
  if (!isFromOurApps(request)) {
    return errors.unauthorized();
  }

  const input = await readBody(request, outlineRunSchema);
  return NextResponse.json(await isOutlining(input));
}

export const POST = withApiErrorBoundary("/internal/outline-run", readOutlineRun);
