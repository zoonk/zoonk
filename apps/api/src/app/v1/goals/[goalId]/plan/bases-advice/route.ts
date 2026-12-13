import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { getPathBasesAdvice } from "@zoonk/core/plans/get-bases-advice";
import { NextResponse } from "next/server";

async function adviseOnBases(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/plan/bases-advice">,
) {
  const path = await readPathParams(context, goalPathParamsSchema);

  const result = await getPathBasesAdvice(path.goalId);

  return result.status === "ready" ? NextResponse.json(result.advice) : accessError(result.status);
}

export const POST = withApiErrorBoundary("/v1/goals/[goalId]/plan/bases-advice", adviseOnBases);
