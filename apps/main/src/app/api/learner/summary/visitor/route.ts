import { type LearnerSummaryResponse } from "@zoonk/learner-web/lib/learner/learner-summary-response";
import { NextResponse } from "next/server";

/**
 * The summary for a browser without a session cookie, which `next.config.ts` sends here. Drawn at
 * build, so no function runs for it. A build can't know when it will be asked, so it's read at 1:
 * any time after 0 tells the browser a read confirmed the visitor, which a page's seed (0) doesn't.
 */
export function GET(): NextResponse<LearnerSummaryResponse> {
  return NextResponse.json(
    { readAt: 1, status: "visitor" },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
