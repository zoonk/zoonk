import { createErrorResponse, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { startOnce } from "@/workflows/_shared/run-token";
import { examWordingSweepWorkflow } from "@/workflows/sweeps/exam-wording-sweep-workflow";
import { STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { getStaffActor } from "@zoonk/core/staff/get-staff-actor";
import { NextResponse } from "next/server";
import { loginRefusal } from "../content-fixes/_utils/response";

export const POST = withApiErrorBoundary(async () => {
  const result = await getStaffActor(STAFF_REPAIR_SCOPE);

  if (result.status === "ready") {
    const runId = await startOnce(examWordingSweepWorkflow, [], "staff-exam-wording");
    return NextResponse.json({ runId }, { status: httpStatus.accepted });
  }

  if (result.status === "missingScope") {
    return createErrorResponse({
      code: "REPAIR_SCOPE_REQUIRED",
      message: "Log in with pnpm zoonk login --repair to word existing exams.",
      status: httpStatus.forbidden,
    });
  }

  return loginRefusal(result.status);
});
