import { withApiErrorBoundary } from "@/lib/api-handler";
import { learnerAccessError } from "@/lib/learner-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams, readQueryParams } from "@/lib/request-input";
import {
  explorationListQuerySchema,
  saveExplorationInputSchema,
} from "@zoonk/core/situations/contract";
import { listExplorations } from "@zoonk/core/situations/list-explorations";
import { saveExploration } from "@zoonk/core/situations/save-exploration";
import { NextResponse } from "next/server";

type ExplorationsContext = RouteContext<"/v1/goals/[goalId]/explorations">;

async function list(request: Request, context: ExplorationsContext) {
  const { goalId } = await readPathParams(context, goalPathParamsSchema);
  const { stepIds } = readQueryParams(request, explorationListQuerySchema);
  const result = await listExplorations({ goalId, stepIds });

  if (result.status !== "ready") {
    return learnerAccessError(result.status);
  }

  return NextResponse.json({ explorations: result.explorations });
}

async function save(request: Request, context: ExplorationsContext) {
  const [{ goalId }, input] = await Promise.all([
    readPathParams(context, goalPathParamsSchema),
    readBody(request, saveExplorationInputSchema),
  ]);

  const result = await saveExploration({ goalId, input });

  if (result.status !== "saved") {
    return learnerAccessError(result.status);
  }

  return new Response(null, { status: 204 });
}

export const GET = withApiErrorBoundary("/v1/goals/[goalId]/explorations", list);
export const PUT = withApiErrorBoundary("/v1/goals/[goalId]/explorations", save);
