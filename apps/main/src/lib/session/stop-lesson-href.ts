import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { SESSION_GOAL_PARAM } from "@zoonk/learner-web/lib/session/session-goal-param";
import { SESSION_STOP_PARAM } from "@zoonk/learner-web/lib/session/session-stop-param";

type ShownStop = Pick<GoalStop, "key" | "lessonId">;

/** A written lesson's own page, so a tap shows it at once. */
export function getStopLessonHref({
  goalId,
  stop,
}: {
  goalId: string;
  stop: ShownStop & { lessonId: string };
}) {
  const query = new URLSearchParams({
    [SESSION_GOAL_PARAM]: goalId,
    [SESSION_STOP_PARAM]: stop.key,
  });

  return `/learn/${stop.lessonId}?${query}` as const;
}
