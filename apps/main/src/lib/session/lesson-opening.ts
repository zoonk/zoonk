import { type GoalStop } from "@zoonk/core/sets/set-contract";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { SESSION_GOAL_PARAM } from "./session-goal-param";
import { SESSION_STOP_PARAM } from "./session-stop-param";

const SET_PARAM = "set";

/** A lesson opened as a stop of a goal's set: its page starts the stop as it loads. */
export const stopLessonOpeningSchema = z.object({
  goalId: uuidSchema(),
  setId: uuidSchema().nullable(),
  stopKey: z.string().min(1),
});

export type LessonOpening = z.infer<typeof stopLessonOpeningSchema> | "invalid" | null;

type ShownStop = Pick<GoalStop, "key" | "lessonId">;

/** A written lesson's own page, so a tap shows it at once. */
export function getStopLessonHref({
  goalId,
  setId,
  stop,
}: {
  goalId: string;
  setId: string | null;
  stop: ShownStop & { lessonId: string };
}) {
  const query = new URLSearchParams({
    [SESSION_GOAL_PARAM]: goalId,
    ...(setId && { [SET_PARAM]: setId }),
    [SESSION_STOP_PARAM]: stop.key,
  });

  return `/learn/${stop.lessonId}?${query}` as const;
}

export function readLessonOpening(
  query: Record<string, string | string[] | undefined>,
): LessonOpening {
  if (query[SESSION_STOP_PARAM] === undefined) {
    return null;
  }

  const parsed = stopLessonOpeningSchema.safeParse({
    goalId: query[SESSION_GOAL_PARAM],
    setId: query[SET_PARAM] ?? null,
    stopKey: query[SESSION_STOP_PARAM],
  });

  return parsed.success ? parsed.data : "invalid";
}
