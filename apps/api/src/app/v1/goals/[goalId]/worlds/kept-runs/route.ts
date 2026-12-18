import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { learnerAccessError } from "@/lib/learner-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { keepSituationRunSchema } from "@zoonk/core/situations/contract";
import { keepSituationRun } from "@zoonk/core/situations/keep-situation-run";
import { NextResponse } from "next/server";

async function keep(
  request: Request,
  context: RouteContext<"/v1/goals/[goalId]/worlds/kept-runs">,
) {
  const [{ goalId }, input] = await Promise.all([
    readPathParams(context, goalPathParamsSchema),
    readBody(request, keepSituationRunSchema),
  ]);

  const result = await keepSituationRun({ goalId, input });

  switch (result.status) {
    case "kept":
      return NextResponse.json(result.world);
    case "ignored":
      return new Response(null, { status: 204 });
    case "invalid":
      return errors.unprocessableEntity("The moves don't fit this situation");
    case "notFound":
    case "unauthorized":
      return learnerAccessError(result.status);
    default:
      return result satisfies never;
  }
}

export const POST = withApiErrorBoundary("/v1/goals/[goalId]/worlds/kept-runs", keep);
