import { lessonClockInputSchema } from "@zoonk/core/lesson-player/lesson-clock-contract";
import {
  type LessonClockOutcome,
  updateLessonClock,
} from "@zoonk/core/lesson-player/update-lesson-clock";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";

/** A route, not a Server Action: the pause sent as the page hides is a keepalive request. */
export const POST = appPostRoute<{ lessonId: string }>(
  "lessonClockRoute",
  async (request, { lessonId }): Promise<LessonClockOutcome> => {
    const input = lessonClockInputSchema.safeParse(await readJsonBody(request));

    if (!input.success) {
      await logRefusedInput("lessonClockRoute", input.error);
      return { status: "notFound" };
    }

    return updateLessonClock({ input: input.data, lessonId });
  },
);
