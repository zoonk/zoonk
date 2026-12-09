import { withApiErrorBoundary } from "@/lib/api-handler";
import { readQueryParams } from "@/lib/request-input";
import { showsMapReview } from "@/lib/study-client-features";
import {
  mergeTodayProgress,
  serializePathToday,
  serializeToday,
} from "@/lib/study-session-serializers";
import { todayUnavailableError } from "@/lib/today-errors";
import { todayStudySessionInputSchema } from "@zoonk/core/sessions/contract";
import { getToday as getPathToday } from "@zoonk/core/view-models/today/get-today";
import { getTodayView } from "@zoonk/core/view-models/today/get-today-view";
import { NextResponse } from "next/server";

async function getToday(request: Request) {
  const query = readQueryParams(request, todayStudySessionInputSchema);

  const [result, previous] = await Promise.all([
    getPathToday(query),
    getTodayView({ ...query, showsMapReview: showsMapReview(request) }),
  ]);

  if (result.status !== "ready") {
    return todayUnavailableError(result);
  }

  const legacy = previous.status === "ready" ? serializeToday(previous.today) : null;

  return NextResponse.json({
    ...legacy,
    ...serializePathToday(result.today),
    goal: { ...legacy?.goal, ...result.today.goal },
    lessonStatus: { ...legacy?.lessonStatus, ...result.today.lessonStatus },
    progress: mergeTodayProgress({ legacy: previous, path: result.today.progress }),
    studiedToday: result.today.week.days.some(
      (day) => day.date === result.today.week.today && day.studied,
    ),
  });
}

export const GET = withApiErrorBoundary(getToday);
