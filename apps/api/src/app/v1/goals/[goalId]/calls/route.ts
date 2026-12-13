import { withApiErrorBoundary } from "@/lib/api-handler";
import { languageError } from "@/lib/language-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams, readQueryParams } from "@/lib/request-input";
import { callHistoryQuerySchema } from "@zoonk/core/language/conversations/call-page-contract";
import { listCalls } from "@zoonk/core/language/conversations/list-calls";
import { NextResponse } from "next/server";

async function readCalls(request: Request, context: RouteContext<"/v1/goals/[goalId]/calls">) {
  const { goalId } = await readPathParams(context, goalPathParamsSchema);
  const { cursor } = readQueryParams(request, callHistoryQuerySchema);
  const result = await listCalls({ cursor, goalId });

  return result.status === "ready"
    ? NextResponse.json(result.history)
    : languageError(result.status, "Goal not found");
}
export const GET = withApiErrorBoundary("/v1/goals/[goalId]/calls", readCalls);
