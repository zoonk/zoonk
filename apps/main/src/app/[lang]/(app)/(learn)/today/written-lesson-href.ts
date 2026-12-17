import { getStopLessonHref } from "@/lib/session/stop-lesson-href";
import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { findSetStop } from "@zoonk/learn/session/set-stops";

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
  const { next } = today;

  if (next.status !== "study") {
    return null;
  }

  const stop = findSetStop(next, ({ key }) => key === next.nextKey);
  return stop ? writtenLessonHref({ stop, today }) : null;
}
