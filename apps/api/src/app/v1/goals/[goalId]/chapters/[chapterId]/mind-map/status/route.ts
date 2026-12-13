import { withApiErrorBoundary } from "@/lib/api-handler";
import { learnerAccessError } from "@/lib/learner-errors";
import { goalChapterPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { getChapterMindMapStatus } from "@zoonk/core/mind-maps/get-chapter-mind-map-status";
import { NextResponse } from "next/server";

async function getStatus(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/chapters/[chapterId]/mind-map/status">,
) {
  const path = await readPathParams(context, goalChapterPathParamsSchema);

  const result = await getChapterMindMapStatus(path);

  if (result.status !== "ready") {
    return learnerAccessError(result.status);
  }

  return NextResponse.json(result.mindMap, { headers: { "Cache-Control": "no-store" } });
}

export const GET = withApiErrorBoundary(
  "/v1/goals/[goalId]/chapters/[chapterId]/mind-map/status",
  getStatus,
);
