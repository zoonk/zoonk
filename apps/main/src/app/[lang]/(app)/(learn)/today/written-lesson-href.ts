import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { getUpNext } from "@zoonk/learn/session/set-stops";
import { getStopLessonHref } from "@zoonk/learner-web/lib/session/stop-lesson-href";

export function writtenLessonHref({ stop, today }: { stop: GoalStop; today: GoalTodayView }) {
  const { lessonId } = stop;

  return !stop.hold &&
    stop.kind === "lesson" &&
    lessonId &&
    today.lessonStatus[lessonId] === "ready"
    ? getStopLessonHref({ goalId: today.goal.id, stop: { ...stop, lessonId } })
    : null;
}

export function nextLessonHref(today: GoalTodayView) {
  const stop = getUpNext(today.next);
  return stop ? writtenLessonHref({ stop, today }) : null;
}
