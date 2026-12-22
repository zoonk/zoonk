import { lessonPlaceInputSchema } from "@zoonk/core/lesson-player/lesson-place-contract";
import {
  type LessonPlaceOutcome,
  updateLessonPlace,
} from "@zoonk/core/lesson-player/update-lesson-place";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";

export const POST = appPostRoute<{ lessonId: string }>(
  "lessonPlaceRoute",
  async (request, { lessonId }): Promise<LessonPlaceOutcome> => {
    const input = lessonPlaceInputSchema.safeParse(await readJsonBody(request));

    if (!input.success) {
      await logRefusedInput("lessonPlaceRoute", input.error);
      return { status: "notFound" };
    }

    return updateLessonPlace({ input: input.data, lessonId });
  },
);
