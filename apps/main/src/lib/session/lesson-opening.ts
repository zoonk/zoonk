import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { SESSION_GOAL_PARAM } from "./session-goal-param";
import { SESSION_STOP_PARAM } from "./session-stop-param";
import { STOP_LESSON_SET_PARAM } from "./stop-lesson-href";

/** A lesson opened as a stop of a goal's set: its page starts the stop as it loads. */
export const stopLessonOpeningSchema = z.object({
  goalId: uuidSchema(),
  setId: uuidSchema(),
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
    setId: query[STOP_LESSON_SET_PARAM],
    stopKey: query[SESSION_STOP_PARAM],
  });

  return parsed.success ? parsed.data : "invalid";
}
