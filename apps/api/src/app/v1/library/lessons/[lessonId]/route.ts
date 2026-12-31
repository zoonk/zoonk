import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { toAppSteps } from "@/lib/app-steps";
import { withApiImageUrls } from "@/lib/file-urls";
import { lessonPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { getLessonVisit } from "@zoonk/core/lesson-player/get-lesson-progress";
import { getPlayableLibraryLesson } from "@zoonk/core/lesson-player/get-playable-library-lesson";
import { getLessonGoalConnection } from "@zoonk/core/plans/get-lesson-goal-connection";
import { wordTutorSuggestions } from "@zoonk/player/questions/tutor-suggestion-words";
import { NextResponse } from "next/server";

async function getLibraryLessonRoute(
  _request: Request,
  context: RouteContext<"/v1/library/lessons/[lessonId]">,
) {
  const parsed = await readPathParams(context, lessonPathParamsSchema);

  const result = await getPlayableLibraryLesson({ lessonId: parsed.lessonId });

  if (!result) {
    return errors.notFound();
  }

  if (result.status !== "ready") {
    return NextResponse.json(withApiImageUrls(result));
  }

  const [visit, goalConnection, tutorSuggestions, steps] = await Promise.all([
    getLessonVisit({ lessonId: parsed.lessonId }),
    getLessonGoalConnection({ lessonId: parsed.lessonId }),
    wordTutorSuggestions(result.lesson.language),
    toAppSteps(result.lesson.steps),
  ]);

  const openers = visit.openers && (await toAppSteps(visit.openers));

  return NextResponse.json(
    withApiImageUrls({
      ...result,
      goalConnection,
      lesson: { ...result.lesson, steps },
      ...visit,
      ...(openers && { openers }),
      tutorSuggestions,
    }),
  );
}

export const GET = withApiErrorBoundary("/v1/library/lessons/[lessonId]", getLibraryLessonRoute);
