import { stopLessonOpeningSchema } from "@/lib/session/lesson-opening";
import { startStopLesson } from "@/lib/session/start-stop-lesson";
import { libraryLessonStartInputSchema } from "@zoonk/core/lesson-player/contract";
import { startLibraryLesson } from "@zoonk/core/lesson-player/start-library-lesson";
import { isSameOriginRequest } from "@zoonk/learner-web/lib/http/is-same-origin-request";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { safeAsync } from "@zoonk/utils/error";
import { httpStatus } from "@zoonk/utils/http-status";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";

const lessonIdSchema = uuidSchema();

const startSchema = libraryLessonStartInputSchema.extend({
  stop: stopLessonOpeningSchema.optional(),
});

/**
 * A plain HTTP request, not a Server Action: an action's React Flight response could replace a
 * prefetched lesson while its route params still resolve. Every business outcome is a 200.
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/library/lessons/[lessonId]/starts">,
) {
  if (!isSameOriginRequest(request.headers)) {
    return new Response(null, { status: 403 });
  }

  const [{ lessonId }, body] = await Promise.all([
    context.params,
    request.json().then(
      (json: unknown) => json,
      () => null,
    ),
  ]);

  const input = startSchema.safeParse(body ?? {});

  if (!lessonIdSchema.safeParse(lessonId).success || !input.success) {
    await logRefusedInput("libraryLessonStartRoute", input.error);
    return new Response(null, { status: 400 });
  }

  const { stop, ...start } = input.data;

  const { data: response, error } = await safeAsync(async () =>
    Response.json(
      stop
        ? await startStopLesson({ lessonId, stop: { ...stop, timeZone: start.timeZone } })
        : await startLibraryLesson({ input: start, lessonId }),
    ),
  );

  if (error) {
    reportFailure("Failed to start a lesson", { error, key: "libraryLessonStartRoute" });
    return new Response(null, { status: httpStatus.internalError });
  }

  return response;
}
