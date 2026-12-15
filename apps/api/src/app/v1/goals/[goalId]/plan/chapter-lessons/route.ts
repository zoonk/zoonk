import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { planChangedWhileSaving } from "@/lib/plan-errors";
import { readBody, readPathParams } from "@/lib/request-input";
import { changeChapterLessons } from "@zoonk/core/plans/change-chapter-lessons";
import { changeChapterLessonsSchema } from "@zoonk/core/plans/chapter-lessons-contract";
import { type NextRequest } from "next/server";

async function changeLessons(
  request: NextRequest,
  context: RouteContext<"/v1/goals/[goalId]/plan/chapter-lessons">,
) {
  const [body, path] = await Promise.all([
    readBody(request, changeChapterLessonsSchema),
    readPathParams(context, goalPathParamsSchema),
  ]);

  const { status } = await changeChapterLessons({ goalId: path.goalId, ...body });

  if (status === "conflict") {
    return planChangedWhileSaving();
  }

  if (status !== "applied") {
    return accessError(status);
  }

  return new Response(null, { status: 204 });
}

export const POST = withApiErrorBoundary("/v1/goals/[goalId]/plan/chapter-lessons", changeLessons);
