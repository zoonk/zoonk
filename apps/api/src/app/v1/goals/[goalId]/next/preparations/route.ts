import { httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalNextUnavailableError } from "@/lib/goal-next-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { startAskedPreparation } from "@/lib/session-preparation";
import { prepareGoalNext } from "@zoonk/core/stops/prepare-goal-next";
import { prepareGoalNextBodySchema } from "@zoonk/core/stops/stop-action-contract";
import { type NextRequest, NextResponse } from "next/server";

async function createNextPreparation(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/next/preparations">,
) {
  const [body, { goalId }] = await Promise.all([
    readBody(request, prepareGoalNextBodySchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const result = await prepareGoalNext({ ...body, goalId });

  if (result.status === "ready") {
    return NextResponse.json(result.next);
  }

  if (result.status !== "needed") {
    return goalNextUnavailableError(result);
  }

  const { guest, lessonsAskedAt, userId } = result;
  const runId = await startAskedPreparation({ goalId, lessonsAskedAt, userId });

  return NextResponse.json(
    { generationId: guest ? null : runId, status: "preparing" },
    { status: httpStatus.accepted },
  );
}

export const POST = withApiErrorBoundary(
  "/v1/goals/[goalId]/next/preparations",
  createNextPreparation,
);
