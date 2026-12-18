import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { usageDecisionError } from "@/lib/lesson-player-errors";
import { lessonPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { libraryLessonStartInputSchema } from "@zoonk/core/lesson-player/contract";
import { LESSON_PLAYER_ERROR_CODES } from "@zoonk/core/lesson-player/error-codes";
import { startLibraryLesson } from "@zoonk/core/lesson-player/start-library-lesson";
import { type NextRequest, NextResponse } from "next/server";

const CREATED = 201;

async function createLibraryLessonStart(
  request: NextRequest,
  context: RouteContext<"/v1/library/lessons/[lessonId]/starts">,
) {
  const [body, path] = await Promise.all([
    readBody(request, libraryLessonStartInputSchema),
    readPathParams(context, lessonPathParamsSchema),
  ]);

  const outcome = await startLibraryLesson({ input: body, lessonId: path.lessonId });

  if (outcome.status === "started") {
    return NextResponse.json(outcome.run, { status: CREATED });
  }

  if (outcome.status === "retryable") {
    return errors.internal();
  }

  if (outcome.status === "notFound") {
    return errors.notFound();
  }

  if (outcome.status === "setupRequired") {
    return createErrorResponse({
      code: LESSON_PLAYER_ERROR_CODES.setupRequired,
      message: "Answer the goal's required question first",
      status: httpStatus.conflict,
    });
  }

  return usageDecisionError(outcome);
}

export const POST = withApiErrorBoundary(
  "/v1/library/lessons/[lessonId]/starts",
  createLibraryLessonStart,
);
