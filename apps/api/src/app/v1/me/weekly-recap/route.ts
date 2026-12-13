import { withApiErrorBoundary } from "@/lib/api-handler";
import { readQueryParams } from "@/lib/request-input";
import { studySessionError } from "@/lib/study-session-errors";
import { serializeWeeklyRecap } from "@/lib/weekly-recap-response";
import { weeklyRecapInputSchema } from "@zoonk/core/milestones/contract";
import { getStudiedWeeklyRecap } from "@zoonk/core/milestones/get-weekly-recap";
import { NextResponse } from "next/server";

async function getRecap(request: Request) {
  const query = readQueryParams(request, weeklyRecapInputSchema);

  const result = await getStudiedWeeklyRecap(query);

  if (result.status !== "ready") {
    return studySessionError(result);
  }

  return NextResponse.json(serializeWeeklyRecap(result.recap));
}

export const GET = withApiErrorBoundary("/v1/me/weekly-recap", getRecap);
