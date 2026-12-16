import { withApiErrorBoundary } from "@/lib/api-handler";
import { languageError } from "@/lib/language-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { listUnitCalls } from "@zoonk/core/language/conversations/list-unit-calls";
import { NextResponse } from "next/server";

async function readUnits(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/unit-calls">,
) {
  const { goalId } = await readPathParams(context, goalPathParamsSchema);
  const result = await listUnitCalls({ goalId });

  return result.status === "ready"
    ? NextResponse.json(result.calls)
    : languageError(result.status, "Goal not found");
}
export const GET = withApiErrorBoundary("/v1/goals/[goalId]/unit-calls", readUnits);
