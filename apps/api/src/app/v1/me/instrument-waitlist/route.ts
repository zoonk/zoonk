import { accessErrorCodes } from "@/lib/access-error-codes";
import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { instrumentWaitlistJoinSchema } from "@zoonk/core/instrument-waitlist/instrument-waitlist-contract";
import { joinInstrumentWaitlist } from "@zoonk/core/instrument-waitlist/join-instrument-waitlist";
import { listInstrumentWaitlist } from "@zoonk/core/instrument-waitlist/list-instrument-waitlist";
import { type NextRequest, NextResponse } from "next/server";

async function listEntries() {
  const entries = await listInstrumentWaitlist();

  if (!entries) {
    return errors.unauthorized();
  }

  return NextResponse.json({ entries });
}

async function joinWaitlist(request: NextRequest) {
  const parsed = await readBody(request, instrumentWaitlistJoinSchema);

  const result = await joinInstrumentWaitlist(parsed);

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "signInRequired") {
    return createErrorResponse({
      code: accessErrorCodes.accountRequired,
      message: "Create an account to join the waitlist",
      status: httpStatus.forbidden,
    });
  }

  return NextResponse.json({ entry: result.entry });
}

export const GET = withApiErrorBoundary("/v1/me/instrument-waitlist", listEntries);
export const POST = withApiErrorBoundary("/v1/me/instrument-waitlist", joinWaitlist);
