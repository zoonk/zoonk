import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { planChangedWhileSaving } from "@/lib/plan-errors";
import { readBody, readPathParams } from "@/lib/request-input";
import { addBackToPlan } from "@zoonk/core/plans/add-back-to-plan";
import { planAdditionSchema } from "@zoonk/core/plans/plan-addition-contract";
import { type NextRequest } from "next/server";

async function addToPlan(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/plan/additions">,
) {
  const [{ key }, path] = await Promise.all([
    readBody(request, planAdditionSchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const { status } = await addBackToPlan({ goalId: path.goalId, key });

  if (status === "conflict") {
    return planChangedWhileSaving();
  }

  if (status !== "applied") {
    return accessError(status);
  }

  return new Response(null, { status: 204 });
}

export const POST = withApiErrorBoundary("/v1/goals/[goalId]/plan/additions", addToPlan);
