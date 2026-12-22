import {
  lessonStepCheckInputSchema,
  lessonStepCheckResultSchema,
} from "@zoonk/core/lesson-player/contract";
import { postAsLearner } from "@zoonk/learner-web/lib/api/learner-api";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { type LessonCheckOutcome } from "@zoonk/player/lesson/lesson-player-types";
import { httpStatus } from "@zoonk/utils/http-status";
import { uuidSchema } from "@zoonk/utils/uuid-schema";

const INVALID_ANSWER = 422;
const stepIdSchema = uuidSchema();

/**
 * The player keeps and resends a 500, an answer still being checked or one sent after its session
 * ended (it may come back); a finished run or an answer that doesn't fit the screen is a refusal no
 * retry changes.
 */
export const POST = appPostRoute<{ stepId: string }>(
  "lessonStepCheckRoute",
  async (request, { stepId }): Promise<LessonCheckOutcome> => {
    const input = lessonStepCheckInputSchema.safeParse(await readJsonBody(request));

    if (!input.success || !stepIdSchema.safeParse(stepId).success) {
      await logRefusedInput("lessonStepCheckRoute", input.error);
      return { status: "refused" };
    }

    const response = await postAsLearner({ body: input.data, path: `/v1/steps/${stepId}/checks` });

    if (response.ok) {
      const result = lessonStepCheckResultSchema.safeParse(response.json);
      return result.success ? { result: result.data, status: "checked" } : { status: "failed" };
    }

    return response.status === httpStatus.conflict ||
      response.status === httpStatus.notFound ||
      response.status === INVALID_ANSWER
      ? { status: "refused" }
      : { status: "failed" };
  },
);
