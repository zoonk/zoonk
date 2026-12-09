import { withApiErrorBoundary } from "@/lib/api-handler";
import { readQueryParams } from "@/lib/request-input";
import { studySessionError } from "@/lib/study-session-errors";
import { serializeWeeklyRecap } from "@/lib/study-session-serializers";
import { weeklyRecapInputSchema } from "@zoonk/core/milestones/contract";
import { getStudiedWeeklyRecap, getWeeklyRecap } from "@zoonk/core/milestones/get-weekly-recap";
import { NextResponse } from "next/server";

async function getRecap(request: Request) {
  const query = readQueryParams(request, weeklyRecapInputSchema);

  const [result, legacy] = await Promise.all([getStudiedWeeklyRecap(query), getWeeklyRecap(query)]);

  if (result.status !== "ready") {
    return studySessionError(result);
  }

  const previous = new Map(
    legacy.status === "ready" ? legacy.recap.days.map((day) => [day.date.getTime(), day]) : [],
  );

  return NextResponse.json(
    serializeWeeklyRecap({
      ...result.recap,
      days: result.recap.days.map((day) => ({ ...previous.get(day.date.getTime()), ...day })),
    }),
  );
}

export const GET = withApiErrorBoundary(getRecap);
