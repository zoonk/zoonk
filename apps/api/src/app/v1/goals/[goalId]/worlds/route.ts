import { withApiErrorBoundary } from "@/lib/api-handler";
import { learnerAccessError } from "@/lib/learner-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { listSituationWorlds } from "@zoonk/core/situations/list-situation-worlds";
import { NextResponse } from "next/server";

async function list(_request: Request, context: RouteContext<"/v1/goals/[goalId]/worlds">) {
  const { goalId } = await readPathParams(context, goalPathParamsSchema);
  const result = await listSituationWorlds({ goalId });

  if (result.status !== "ready") {
    return learnerAccessError(result.status);
  }

  return NextResponse.json({ worlds: result.worlds });
}

export const GET = withApiErrorBoundary("/v1/goals/[goalId]/worlds", list);
