import { withApiErrorBoundary } from "@/lib/api-handler";
import { NextResponse } from "next/server";

/** Always null: apps built from v2.13.0 read it. */
function getGoalMistakePattern() {
  return Promise.resolve(NextResponse.json({ pattern: null }));
}

export const GET = withApiErrorBoundary(
  "/v1/goals/[goalId]/mistake-pattern",
  getGoalMistakePattern,
);
