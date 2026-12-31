import { withApiErrorBoundary } from "@/lib/api-handler";
import { serializeLearn } from "@/lib/learn-response";
import { readQueryParams } from "@/lib/request-input";
import { todayUnavailableError } from "@/lib/today-errors";
import { todayStudySessionInputSchema } from "@zoonk/core/sessions/contract";
import { getLearn } from "@zoonk/core/view-models/learn/get-learn";
import { NextResponse } from "next/server";

async function readLearn(request: Request) {
  const result = await getLearn(readQueryParams(request, todayStudySessionInputSchema));

  return result.status === "ready"
    ? NextResponse.json(serializeLearn(result.learn))
    : todayUnavailableError(result);
}

export const GET = withApiErrorBoundary("/v1/learn", readLearn);
