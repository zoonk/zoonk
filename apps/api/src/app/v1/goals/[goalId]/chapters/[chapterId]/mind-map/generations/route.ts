import { acceptedGeneration } from "@/lib/accepted-generation";
import { accessError, errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { usageDecisionError } from "@/lib/lesson-player-errors";
import { goalChapterPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { requestChapterMindMap } from "@zoonk/core/mind-maps/request-chapter-mind-map";
import { NextResponse } from "next/server";

async function createMindMapGeneration(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/chapters/[chapterId]/mind-map/generations">,
) {
  const path = await readPathParams(context, goalChapterPathParamsSchema);

  const result = await requestChapterMindMap(path);

  if (result.status === "unauthorized" || result.status === "notFound") {
    return accessError(result.status);
  }

  if (result.status === "unavailable") {
    return errors.unprocessableEntity("This chapter has no mind map");
  }

  if (result.status === "refused") {
    return usageDecisionError(result.decision);
  }

  if (result.status === "ready") {
    return NextResponse.json({ generationId: null, status: "ready" });
  }

  return acceptedGeneration(result.generationId, result.status);
}

export const POST = withApiErrorBoundary(
  "/v1/goals/[goalId]/chapters/[chapterId]/mind-map/generations",
  createMindMapGeneration,
);
