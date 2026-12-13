import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readQueryParams } from "@/lib/request-input";
import { getCurrentMemoryInsight } from "@zoonk/core/memory/insights/get-current-memory-insight";
import { memoryInsightQuerySchema } from "@zoonk/core/memory/memory-contract";
import { NextResponse } from "next/server";

async function getCurrentInsight(request: Request) {
  const query = readQueryParams(request, memoryInsightQuerySchema);

  const result = await getCurrentMemoryInsight(query);

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  return NextResponse.json({ insight: result.insight });
}

export const GET = withApiErrorBoundary("/v1/me/memory/insights/current", getCurrentInsight);
