import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { schoolWritingWorkflow } from "@/workflows/schools/school-writing-workflow";
import { FOLLOW_UP_SECRET_HEADER } from "@zoonk/core/follow-ups/follow-up-contract";
import { matchesSharedSecret } from "@zoonk/utils/shared-secret";
import { NextResponse } from "next/server";
import { start } from "workflow/api";

/** The schools app asks this right after a student hands in a text. The run reads which from the database. */
async function readNow(request: Request) {
  if (
    !matchesSharedSecret(
      process.env.APP_FOLLOW_UP_SECRET,
      request.headers.get(FOLLOW_UP_SECRET_HEADER),
    )
  ) {
    return errors.unauthorized();
  }

  const { runId } = await start(schoolWritingWorkflow, []);
  return NextResponse.json({ runId }, { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary("/internal/school-writing", readNow);
