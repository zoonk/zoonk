import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { scheduleLiveCallDeadline } from "@/lib/live-call-deadline";
import { readBody } from "@/lib/request-input";
import { FOLLOW_UP_SECRET_HEADER } from "@zoonk/core/follow-ups/follow-up-contract";
import { liveCallDeadlineSchema } from "@zoonk/core/live-calls/ask-for-deadline";
import { matchesSharedSecret } from "@zoonk/utils/shared-secret";
import { NextResponse } from "next/server";

/** An app of ours that runs no workflows asks this before it answers a call. */
async function acceptDeadline(request: Request) {
  if (
    !matchesSharedSecret(
      process.env.APP_FOLLOW_UP_SECRET,
      request.headers.get(FOLLOW_UP_SECRET_HEADER),
    )
  ) {
    return errors.unauthorized();
  }

  const { runId } = await scheduleLiveCallDeadline(await readBody(request, liveCallDeadlineSchema));

  return NextResponse.json({ runId }, { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary("/internal/live-call-deadline", acceptDeadline);
