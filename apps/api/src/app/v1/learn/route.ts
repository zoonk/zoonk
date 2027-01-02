import { withApiErrorBoundary } from "@/lib/api-handler";
import { serializeLearn } from "@/lib/learn-response";
import { readQueryParams } from "@/lib/request-input";
import { todayUnavailableError } from "@/lib/today-errors";
import { getCoveringCompany } from "@zoonk/core/plus/get-covering-company";
import { todayStudySessionInputSchema } from "@zoonk/core/sessions/contract";
import { getLearn } from "@zoonk/core/view-models/learn/get-learn";
import { NextResponse } from "next/server";

async function readLearn(request: Request) {
  const [result, coveredBy] = await Promise.all([
    getLearn(readQueryParams(request, todayStudySessionInputSchema)),
    getCoveringCompany(),
  ]);

  return result.status === "ready"
    ? NextResponse.json(serializeLearn({ coveredBy, learn: result.learn }))
    : todayUnavailableError(result);
}

export const GET = withApiErrorBoundary("/v1/learn", readLearn);
