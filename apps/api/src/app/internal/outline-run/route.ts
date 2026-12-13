import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { isOutlining } from "@/workflows/courses/read-outline-run";
import { FOLLOW_UP_SECRET_HEADER } from "@zoonk/core/follow-ups/follow-up-contract";
import { outlineRunSchema } from "@zoonk/core/lookahead/outline-run";
import { matchesSharedSecret } from "@zoonk/utils/shared-secret";
import { NextResponse } from "next/server";

async function readOutlineRun(request: Request) {
  if (
    !matchesSharedSecret(
      process.env.APP_FOLLOW_UP_SECRET,
      request.headers.get(FOLLOW_UP_SECRET_HEADER),
    )
  ) {
    return errors.unauthorized();
  }

  const input = await readBody(request, outlineRunSchema);
  return NextResponse.json(await isOutlining(input));
}

export const POST = withApiErrorBoundary("/internal/outline-run", readOutlineRun);
