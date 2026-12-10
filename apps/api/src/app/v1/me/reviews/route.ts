import { withApiErrorBoundary } from "@/lib/api-handler";
import { learnerAccessError } from "@/lib/learner-errors";
import { readQueryParams } from "@/lib/request-input";
import { reviewScheduleInputSchema } from "@zoonk/core/learner/contract";
import { getCurrentUserReviewSchedule } from "@zoonk/core/learner/get-current-user-review-schedule";
import { NextResponse } from "next/server";

async function getReviewSchedule(request: Request) {
  const query = readQueryParams(request, reviewScheduleInputSchema);

  const result = await getCurrentUserReviewSchedule(query);

  if (result.status !== "ready") {
    return learnerAccessError(result.status);
  }

  return NextResponse.json({ dueToday: result.schedule.dueToday });
}

export const GET = withApiErrorBoundary("/v1/me/reviews", getReviewSchedule);
