import { withApiErrorBoundary } from "@/lib/api-handler";
import { readQueryParams } from "@/lib/request-input";
import { todayUnavailableError } from "@/lib/today-errors";
import { serializePathToday } from "@/lib/today-response";
import { getCoveringCompany } from "@zoonk/core/plus/get-covering-company";
import { todayStudySessionInputSchema } from "@zoonk/core/sessions/contract";
import { getToday as getPathToday } from "@zoonk/core/view-models/today/get-today";
import { NextResponse } from "next/server";

async function getToday(request: Request) {
  const query = readQueryParams(request, todayStudySessionInputSchema);

  const [result, coveredBy] = await Promise.all([getPathToday(query), getCoveringCompany()]);

  if (result.status !== "ready") {
    return todayUnavailableError(result);
  }

  return NextResponse.json(serializePathToday({ coveredBy, today: result.today }));
}

export const GET = withApiErrorBoundary("/v1/today", getToday);
