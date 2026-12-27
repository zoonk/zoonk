import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { schoolRoundsWorkflow } from "@/workflows/schools/school-rounds-workflow";
import { FOLLOW_UP_SECRET_HEADER } from "@zoonk/core/follow-ups/follow-up-contract";
import { matchesSharedSecret } from "@zoonk/utils/shared-secret";
import { NextResponse } from "next/server";
import { start } from "workflow/api";

/** The schools app asks this right after an office gave, moved or corrected a test many classes take. The run reads which from the database. */
async function followNow(request: Request) {
  if (
    !matchesSharedSecret(
      process.env.APP_FOLLOW_UP_SECRET,
      request.headers.get(FOLLOW_UP_SECRET_HEADER),
    )
  ) {
    return errors.unauthorized();
  }

  const { runId } = await start(schoolRoundsWorkflow, []);
  return NextResponse.json({ runId }, { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary("/internal/school-rounds", followNow);
