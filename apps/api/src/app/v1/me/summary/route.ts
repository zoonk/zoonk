import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { learnerSummaryResponseSchema } from "@/lib/openapi/schemas/learner-summary";
import { getLearnerSummary } from "@zoonk/core/learner/summary/get-learner-summary";
import { getGoalNext } from "@zoonk/core/sets/get-goal-next";
import { getRequestCountry } from "@zoonk/utils/locale-request";
import { resolveUsageDataSharing } from "@zoonk/utils/usage-data";
import { NextResponse } from "next/server";

async function readNextStop(goalId: string | null) {
  const result = goalId ? await getGoalNext({ goalId }) : null;

  if (result?.status !== "ready" || result.next.status !== "set") {
    return null;
  }

  const { nextKey, review, set } = result.next;
  const stop = review?.key === nextKey ? review : set.stops.find(({ key }) => key === nextKey);

  return stop ? { kind: stop.kind, title: stop.title } : null;
}

async function getCurrentUserSummary(request: Request) {
  const summary = await getLearnerSummary();

  if (!summary) {
    return errors.unauthorized();
  }

  const usageDataSharing = resolveUsageDataSharing({
    choice: summary.analytics.shareUsageData,
    country: getRequestCountry(request.headers),
  });

  const next = await readNextStop(summary.activeGoalId);

  return NextResponse.json(
    learnerSummaryResponseSchema.parse({
      summary: {
        ...summary,
        analytics: { ...summary.analytics, usageDataSharing },
        goals: summary.goals.map((goal) => ({
          ...goal,
          examDate: goal.kind === "exam" ? goal.targetDate : null,
        })),
        next,
      },
    }),
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export const GET = withApiErrorBoundary(getCurrentUserSummary);
