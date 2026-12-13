import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { learnerSummaryResponseSchema } from "@/lib/openapi/schemas/learner-summary";
import { getLearnerSummary } from "@zoonk/core/learner/summary/get-learner-summary";
import { getRequestCountry } from "@zoonk/utils/locale-request";
import { resolveUsageDataSharing } from "@zoonk/utils/usage-data";
import { NextResponse } from "next/server";

async function getCurrentUserSummary(request: Request) {
  const summary = await getLearnerSummary();

  if (!summary) {
    return errors.unauthorized();
  }

  const usageDataSharing = resolveUsageDataSharing({
    choice: summary.analytics.shareUsageData,
    country: getRequestCountry(request.headers),
  });

  return NextResponse.json(
    learnerSummaryResponseSchema.parse({
      summary: {
        ...summary,
        analytics: { ...summary.analytics, usageDataSharing },
        goals: summary.goals.map((goal) => ({
          ...goal,
          examDate: goal.kind === "exam" ? goal.targetDate : null,
        })),
      },
    }),
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export const GET = withApiErrorBoundary("/v1/me/summary", getCurrentUserSummary);
