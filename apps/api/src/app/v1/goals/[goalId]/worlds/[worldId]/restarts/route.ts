import { withApiErrorBoundary } from "@/lib/api-handler";
import { learnerAccessError } from "@/lib/learner-errors";
import { readPathParams } from "@/lib/request-input";
import { situationWorldPathParamsSchema } from "@zoonk/core/situations/contract";
import { restartSituationWorld } from "@zoonk/core/situations/restart-situation-world";
import { NextResponse } from "next/server";

async function restart(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/worlds/[worldId]/restarts">,
) {
  const params = await readPathParams(context, situationWorldPathParamsSchema);
  const result = await restartSituationWorld(params);

  if (result.status !== "restarted") {
    return learnerAccessError(result.status);
  }

  return NextResponse.json(result.world);
}

export const POST = withApiErrorBoundary("/v1/goals/[goalId]/worlds/[worldId]/restarts", restart);
