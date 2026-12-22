import { SESSION_GOAL_PARAM } from "@zoonk/learner-web/lib/session/session-goal-param";
import { SESSION_STOP_PARAM } from "@zoonk/learner-web/lib/session/session-stop-param";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** A lesson opened as a stop of a goal's path: its page starts the stop as it loads. */
export const stopLessonOpeningSchema = z.object({
  goalId: uuidSchema(),
  stopKey: z.string().min(1),
});

export type LessonOpening = z.infer<typeof stopLessonOpeningSchema> | "invalid" | null;

export function readLessonOpening(
  query: Record<string, string | string[] | undefined>,
): LessonOpening {
  if (query[SESSION_STOP_PARAM] === undefined) {
    return null;
  }

  const parsed = stopLessonOpeningSchema.safeParse({
    goalId: query[SESSION_GOAL_PARAM],
    stopKey: query[SESSION_STOP_PARAM],
  });

  return parsed.success ? parsed.data : "invalid";
}
