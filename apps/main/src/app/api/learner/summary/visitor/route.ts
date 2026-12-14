import { type LearnerSummaryResponse } from "@/lib/learner/learner-summary-response";
import { NextResponse } from "next/server";

/**
 * The summary for a browser without a session cookie, which `next.config.ts` sends here. Drawn at
 * build, so no function runs for it. Read at 0, like a page's visitor seed.
 */
export function GET(): NextResponse<LearnerSummaryResponse> {
  return NextResponse.json(
    { readAt: 0, status: "visitor" },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
