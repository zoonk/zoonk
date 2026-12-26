import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { schoolAsksWorkflow } from "@/workflows/schools/school-asks-workflow";
import { FOLLOW_UP_SECRET_HEADER } from "@zoonk/core/follow-ups/follow-up-contract";
import { matchesSharedSecret } from "@zoonk/utils/shared-secret";
import { NextResponse } from "next/server";
import { start } from "workflow/api";

/** The schools app asks this right after a student pressed. The run reads who from the database. */
async function tellNow(request: Request) {
  if (
    !matchesSharedSecret(
      process.env.APP_FOLLOW_UP_SECRET,
      request.headers.get(FOLLOW_UP_SECRET_HEADER),
    )
  ) {
    return errors.unauthorized();
  }

  const { runId } = await start(schoolAsksWorkflow, []);
  return NextResponse.json({ runId }, { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary("/internal/school-asks", tellNow);
