import { createErrorResponse, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { startOnce } from "@/workflows/_shared/run-token";
import { examWordingSweepWorkflow } from "@/workflows/sweeps/exam-wording-sweep-workflow";
import { startExamWordingJob } from "@zoonk/core/staff/exam-wording-job";
import { NextResponse } from "next/server";
import { loginRefusal } from "../content-fixes/_utils/response";

export const POST = withApiErrorBoundary(async () => {
  const result = await startExamWordingJob();

  if ("jobId" in result) {
    const runId = await startOnce(
      examWordingSweepWorkflow,
      [result.jobId],
      `staff-exam-wording:${result.jobId}`,
    );

    return NextResponse.json(
      { jobId: result.jobId, runId, status: result.status },
      { status: httpStatus.accepted },
    );
  }

  if (result.status === "missingScope") {
    return createErrorResponse({
      code: "REPAIR_SCOPE_REQUIRED",
      message: "Log in with pnpm zoonk login --repair to word existing exams.",
      status: httpStatus.forbidden,
    });
  }

  if (result.status === "limited") {
    return createErrorResponse({
      code: "USAGE_LIMIT_REACHED",
      message: result.message,
      status: httpStatus.tooManyRequests,
    });
  }

  return loginRefusal(result.status);
});
