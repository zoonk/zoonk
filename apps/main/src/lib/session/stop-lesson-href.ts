import { type GoalStop } from "@zoonk/core/sets/set-contract";
import { SESSION_GOAL_PARAM } from "./session-goal-param";
import { SESSION_STOP_PARAM } from "./session-stop-param";

export const STOP_LESSON_SET_PARAM = "set";

type ShownStop = Pick<GoalStop, "key" | "lessonId">;

/** A written lesson's own page, so a tap shows it at once. */
export function getStopLessonHref({
  goalId,
  setId,
  stop,
}: {
  goalId: string;
  setId: string;
  stop: ShownStop & { lessonId: string };
}) {
  const query = new URLSearchParams({
    [SESSION_GOAL_PARAM]: goalId,
    [SESSION_STOP_PARAM]: stop.key,
    [STOP_LESSON_SET_PARAM]: setId,
  });

  return `/learn/${stop.lessonId}?${query}` as const;
}
