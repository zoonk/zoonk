import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { lessonPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { lessonPlaceInputSchema } from "@zoonk/core/lesson-player/lesson-place-contract";
import { updateLessonPlace } from "@zoonk/core/lesson-player/update-lesson-place";
import { type NextRequest, NextResponse } from "next/server";

async function updateLibraryLessonPlace(
  request: NextRequest,
  context: RouteContext<"/v1/library/lessons/[lessonId]/place">,
) {
  const [input, path] = await Promise.all([
    readBody(request, lessonPlaceInputSchema),
    readPathParams(context, lessonPathParamsSchema),
  ]);

  const outcome = await updateLessonPlace({ input, lessonId: path.lessonId });

  if (outcome.status === "unauthorized" || outcome.status === "notFound") {
    return accessError(outcome.status);
  }

  return NextResponse.json(outcome);
}

export const POST = withApiErrorBoundary(
  "/v1/library/lessons/[lessonId]/place",
  updateLibraryLessonPlace,
);
