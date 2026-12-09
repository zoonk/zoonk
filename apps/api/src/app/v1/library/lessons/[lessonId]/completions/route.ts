import { serializeBlockCompletion, serializeStory } from "@/lib/activity-response";
import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { lessonPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams, readQueryParams } from "@/lib/request-input";
import { completeLibraryLesson } from "@zoonk/core/lesson-player/complete-library-lesson";
import {
  libraryLessonCompletionInputSchema,
  libraryLessonStoryQuerySchema,
} from "@zoonk/core/lesson-player/completion-input-contract";
import { getLibraryLessonStory } from "@zoonk/core/lesson-player/get-library-lesson-story";
import { type NextRequest, NextResponse } from "next/server";

async function createLibraryLessonCompletion(
  request: NextRequest,
  context: RouteContext<"/v1/library/lessons/[lessonId]/completions">,
) {
  const [body, path] = await Promise.all([
    readBody(request, libraryLessonCompletionInputSchema),
    readPathParams(context, lessonPathParamsSchema),
  ]);

  const outcome = await completeLibraryLesson({ input: body, lessonId: path.lessonId });

  switch (outcome.status) {
    case "unauthorized":
      return errors.unauthorized();
    case "notFound":
      return errors.notFound();
    case "invalid":
      return errors.unprocessableEntity("Answer every screen before finishing the lesson");
    case "completed":
      return NextResponse.json({
        ...outcome.completion,
        studyBlock:
          outcome.completion.studyBlock && serializeBlockCompletion(outcome.completion.studyBlock),
      });
    default:
      return outcome satisfies never;
  }
}

export const POST = withApiErrorBoundary(createLibraryLessonCompletion);

async function readStory(
  request: NextRequest,
  context: RouteContext<"/v1/library/lessons/[lessonId]/completions">,
) {
  const path = await readPathParams(context, lessonPathParamsSchema);
  const query = readQueryParams(request, libraryLessonStoryQuerySchema);
  const outcome = await getLibraryLessonStory({ ...path, ...query });

  if (outcome.status !== "ready") {
    return outcome.status === "unauthorized" ? errors.unauthorized() : errors.notFound();
  }

  return NextResponse.json(serializeStory(outcome.story));
}

export const GET = withApiErrorBoundary(readStory);
