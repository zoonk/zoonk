import { withApiErrorBoundary } from "@/lib/api-handler";
import { readQueryParams } from "@/lib/request-input";
import { todayUnavailableError } from "@/lib/today-errors";
import { serializePathToday } from "@/lib/today-response";
import { todayStudySessionInputSchema } from "@zoonk/core/sessions/contract";
import { getToday as getPathToday } from "@zoonk/core/view-models/today/get-today";
import { NextResponse } from "next/server";

async function getToday(request: Request) {
  const query = readQueryParams(request, todayStudySessionInputSchema);

  const result = await getPathToday(query);

  if (result.status !== "ready") {
    return todayUnavailableError(result);
  }

  return NextResponse.json(serializePathToday(result.today));
}

export const GET = withApiErrorBoundary("/v1/today", getToday);
